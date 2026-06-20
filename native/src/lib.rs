#[macro_use]
extern crate napi_derive;

mod seq_parser;
mod features;
mod homography;
mod warper;
mod mosaic;
mod colormap;
mod session;

use napi::{Env, JsObject, Result};
use session::SessionManager;
use std::sync::Arc;
use parking_lot::Mutex;

static MANAGER: once_cell::sync::Lazy<Arc<Mutex<SessionManager>>> =
    once_cell::sync::Lazy::new(|| Arc::new(Mutex::new(SessionManager::new())));

fn get_manager() -> Arc<Mutex<SessionManager>> {
    MANAGER.clone()
}

fn either_to_option<T>(either: napi::Either<T, napi::JsUndefined>) -> Option<T> {
    match either {
        napi::Either::A(v) => Some(v),
        napi::Either::B(_) => None,
    }
}

#[module_exports]
fn init(_exports: JsObject, _env: Env) -> Result<()> {
    Ok(())
}

#[js_function(1)]
fn create_session(ctx: napi::CallContext) -> Result<napi::JsNumber> {
    let options_either = ctx.try_get::<napi::JsObject>(0)?;
    let options: Option<napi::JsObject> = either_to_option(options_either);
    let manager = get_manager();

    let mut feat_type = features::FeatureType::ORB;
    let mut max_features = 2000usize;
    let mut match_ratio = 0.75f32;
    let mut ransac_threshold = 3.0f64;

    if let Some(opts) = options {
        if let Ok(ft) = opts.get_named_property::<napi::JsString>("featureType") {
            let s = ft.into_utf8()?.as_str()?.to_string();
            feat_type = match s.as_str() {
                "sift" => features::FeatureType::SIFT,
                _ => features::FeatureType::ORB,
            };
        }
        if let Ok(mf) = opts.get_named_property::<napi::JsNumber>("maxFeatures") {
            max_features = mf.get_int32()? as usize;
        }
        if let Ok(mr) = opts.get_named_property::<napi::JsNumber>("matchRatio") {
            match_ratio = mr.get_double()? as f32;
        }
        if let Ok(rt) = opts.get_named_property::<napi::JsNumber>("ransacThreshold") {
            ransac_threshold = rt.get_double()?;
        }
    }

    let id = manager.lock().create_session(
        feat_type,
        max_features,
        match_ratio,
        ransac_threshold,
    );
    ctx.env.create_int32(id as i32)
}

#[js_function(1)]
fn destroy_session(ctx: napi::CallContext) -> Result<napi::JsUndefined> {
    let id = ctx.get::<napi::JsNumber>(0)?.get_int32()? as usize;
    let manager = get_manager();
    manager.lock().destroy_session(id);
    ctx.env.get_undefined()
}

#[js_function(2)]
fn open_seq_stream(ctx: napi::CallContext) -> Result<napi::JsBoolean> {
    let session_id = ctx.get::<napi::JsNumber>(0)?.get_int32()? as usize;
    let file_path = ctx.get::<napi::JsString>(1)?.into_utf8()?.as_str()?.to_string();
    let manager = get_manager();
    let ok = manager.lock().open_seq_stream(session_id, &file_path);
    ctx.env.get_boolean(ok)
}

#[js_function(1)]
fn process_next_frame(ctx: napi::CallContext) -> Result<napi::JsObject> {
    let session_id = ctx.get::<napi::JsNumber>(0)?.get_int32()? as usize;
    let manager = get_manager();
    let result = manager.lock().process_next_frame(session_id);

    let mut obj = ctx.env.create_object()?;
    obj.set_named_property("success", ctx.env.get_boolean(result.success))?;
    obj.set_named_property("frameIndex", ctx.env.create_int32(result.frame_index)?)?;
    obj.set_named_property("featureMatches", ctx.env.create_int32(result.feature_matches as i32)?)?;
    obj.set_named_property("inlierRatio", ctx.env.create_double(result.inlier_ratio)?)?;
    obj.set_named_property("message", ctx.env.create_string_from_std(result.message)?)?;
    obj.set_named_property("skipped", ctx.env.get_boolean(result.skipped))?;
    if let Some(meta) = result.metadata {
        let mut mobj = ctx.env.create_object()?;
        mobj.set_named_property("frameIndex", ctx.env.create_int32(meta.frame_index as i32)?)?;
        mobj.set_named_property("timestamp", ctx.env.create_double(meta.timestamp)?)?;
        mobj.set_named_property("width", ctx.env.create_int32(meta.width as i32)?)?;
        mobj.set_named_property("height", ctx.env.create_int32(meta.height as i32)?)?;
        mobj.set_named_property("bitDepth", ctx.env.create_int32(meta.bit_depth as i32)?)?;

        let mut gps = ctx.env.create_object()?;
        gps.set_named_property("latitude", ctx.env.create_double(meta.gps.latitude)?)?;
        gps.set_named_property("longitude", ctx.env.create_double(meta.gps.longitude)?)?;
        gps.set_named_property("altitude", ctx.env.create_double(meta.gps.altitude)?)?;
        mobj.set_named_property("gps", gps)?;

        let mut att = ctx.env.create_object()?;
        att.set_named_property("roll", ctx.env.create_double(meta.attitude.roll)?)?;
        att.set_named_property("pitch", ctx.env.create_double(meta.attitude.pitch)?)?;
        att.set_named_property("yaw", ctx.env.create_double(meta.attitude.yaw)?)?;
        mobj.set_named_property("attitude", att)?;

        let mut tr = ctx.env.create_object()?;
        tr.set_named_property("min", ctx.env.create_double(meta.temperature_range.0)?)?;
        tr.set_named_property("max", ctx.env.create_double(meta.temperature_range.1)?)?;
        mobj.set_named_property("temperatureRange", tr)?;
        obj.set_named_property("metadata", mobj)?;
    }
    Ok(obj)
}

#[js_function(2)]
fn get_frame_metadata(ctx: napi::CallContext) -> Result<napi::JsUnknown> {
    let session_id = ctx.get::<napi::JsNumber>(0)?.get_int32()? as usize;
    let frame_idx = ctx.get::<napi::JsNumber>(1)?.get_int32()? as usize;
    let manager = get_manager();
    let meta = manager.lock().get_frame_metadata(session_id, frame_idx);
    match meta {
        Some(meta) => {
            let mut mobj = ctx.env.create_object()?;
            mobj.set_named_property("frameIndex", ctx.env.create_int32(meta.frame_index as i32)?)?;
            mobj.set_named_property("timestamp", ctx.env.create_double(meta.timestamp)?)?;
            mobj.set_named_property("width", ctx.env.create_int32(meta.width as i32)?)?;
            mobj.set_named_property("height", ctx.env.create_int32(meta.height as i32)?)?;
            mobj.set_named_property("bitDepth", ctx.env.create_int32(meta.bit_depth as i32)?)?;

            let mut gps = ctx.env.create_object()?;
            gps.set_named_property("latitude", ctx.env.create_double(meta.gps.latitude)?)?;
            gps.set_named_property("longitude", ctx.env.create_double(meta.gps.longitude)?)?;
            gps.set_named_property("altitude", ctx.env.create_double(meta.gps.altitude)?)?;
            mobj.set_named_property("gps", gps)?;

            let mut att = ctx.env.create_object()?;
            att.set_named_property("roll", ctx.env.create_double(meta.attitude.roll)?)?;
            att.set_named_property("pitch", ctx.env.create_double(meta.attitude.pitch)?)?;
            att.set_named_property("yaw", ctx.env.create_double(meta.attitude.yaw)?)?;
            mobj.set_named_property("attitude", att)?;

            let mut tr = ctx.env.create_object()?;
            tr.set_named_property("min", ctx.env.create_double(meta.temperature_range.0)?)?;
            tr.set_named_property("max", ctx.env.create_double(meta.temperature_range.1)?)?;
            mobj.set_named_property("temperatureRange", tr)?;
            Ok(mobj.into_unknown())
        }
        None => Ok(ctx.env.get_null()?.into_unknown()),
    }
}

#[js_function(1)]
fn get_mosaic_data(ctx: napi::CallContext) -> Result<napi::JsObject> {
    let session_id = ctx.get::<napi::JsNumber>(0)?.get_int32()? as usize;
    let manager = get_manager();
    let (data, w, h, min_t, max_t) = manager.lock().get_mosaic_data(session_id);
    let mut obj = ctx.env.create_object()?;
    let buf = ctx.env.create_buffer_with_data(data)?.into_raw();
    obj.set_named_property("data", buf)?;
    obj.set_named_property("width", ctx.env.create_int32(w as i32)?)?;
    obj.set_named_property("height", ctx.env.create_int32(h as i32)?)?;
    obj.set_named_property("minTemp", ctx.env.create_double(min_t)?)?;
    obj.set_named_property("maxTemp", ctx.env.create_double(max_t)?)?;
    Ok(obj)
}

#[js_function(2)]
fn get_mosaic_image(ctx: napi::CallContext) -> Result<napi::JsObject> {
    let session_id = ctx.get::<napi::JsNumber>(0)?.get_int32()? as usize;
    let colormap_either = ctx.try_get::<napi::JsString>(1)?;
    let colormap = match either_to_option(colormap_either) {
        Some(s) => s.into_utf8()?.as_str()?.to_string(),
        None => "iron".to_string(),
    };
    let manager = get_manager();
    let (rgba, w, h, min_t, max_t) = manager.lock().get_mosaic_image(session_id, &colormap);
    let mut obj = ctx.env.create_object()?;
    let buf = ctx.env.create_buffer_with_data(rgba)?.into_raw();
    obj.set_named_property("data", buf)?;
    obj.set_named_property("width", ctx.env.create_int32(w as i32)?)?;
    obj.set_named_property("height", ctx.env.create_int32(h as i32)?)?;
    obj.set_named_property("minTemp", ctx.env.create_double(min_t)?)?;
    obj.set_named_property("maxTemp", ctx.env.create_double(max_t)?)?;
    Ok(obj)
}

#[js_function(1)]
fn get_mosaic_dirty_rect(ctx: napi::CallContext) -> Result<napi::JsObject> {
    let session_id = ctx.get::<napi::JsNumber>(0)?.get_int32()? as usize;
    let manager = get_manager();
    let (x, y, w, h) = manager.lock().get_mosaic_dirty_rect(session_id);
    let mut obj = ctx.env.create_object()?;
    obj.set_named_property("x", ctx.env.create_int32(x)?)?;
    obj.set_named_property("y", ctx.env.create_int32(y)?)?;
    obj.set_named_property("width", ctx.env.create_int32(w as i32)?)?;
    obj.set_named_property("height", ctx.env.create_int32(h as i32)?)?;
    Ok(obj)
}

#[js_function(1)]
fn get_session_stats(ctx: napi::CallContext) -> Result<napi::JsObject> {
    let session_id = ctx.get::<napi::JsNumber>(0)?.get_int32()? as usize;
    let manager = get_manager();
    let stats = manager.lock().get_session_stats(session_id);
    let mut obj = ctx.env.create_object()?;
    obj.set_named_property("totalFrames", ctx.env.create_int32(stats.total_frames as i32)?)?;
    obj.set_named_property("processedFrames", ctx.env.create_int32(stats.processed_frames as i32)?)?;
    obj.set_named_property("mosaicWidth", ctx.env.create_int32(stats.mosaic_width as i32)?)?;
    obj.set_named_property("mosaicHeight", ctx.env.create_int32(stats.mosaic_height as i32)?)?;
    obj.set_named_property("fps", ctx.env.create_double(stats.fps)?)?;
    obj.set_named_property("featureMatches", ctx.env.create_int32(stats.feature_matches as i32)?)?;
    obj.set_named_property("inlierRatio", ctx.env.create_double(stats.inlier_ratio)?)?;
    Ok(obj)
}

#[js_function(1)]
fn reset_mosaic(ctx: napi::CallContext) -> Result<napi::JsUndefined> {
    let session_id = ctx.get::<napi::JsNumber>(0)?.get_int32()? as usize;
    let manager = get_manager();
    manager.lock().reset_mosaic(session_id);
    ctx.env.get_undefined()
}

#[js_function(2)]
fn pixel_to_temperature(ctx: napi::CallContext) -> Result<napi::JsNumber> {
    let session_id = ctx.get::<napi::JsNumber>(0)?.get_int32()? as usize;
    let pixel = ctx.get::<napi::JsNumber>(1)?.get_int32()? as u16;
    let manager = get_manager();
    let temp = manager.lock().pixel_to_temperature(session_id, pixel);
    ctx.env.create_double(temp)
}

#[js_function(3)]
fn set_colormap_range(ctx: napi::CallContext) -> Result<napi::JsUndefined> {
    let session_id = ctx.get::<napi::JsNumber>(0)?.get_int32()? as usize;
    let min_t = ctx.get::<napi::JsNumber>(1)?.get_double()?;
    let max_t = ctx.get::<napi::JsNumber>(2)?.get_double()?;
    let manager = get_manager();
    manager.lock().set_colormap_range(session_id, min_t, max_t);
    ctx.env.get_undefined()
}

#[js_function(3)]
fn export_mosaic(ctx: napi::CallContext) -> Result<napi::JsBoolean> {
    let session_id = ctx.get::<napi::JsNumber>(0)?.get_int32()? as usize;
    let file_path = ctx.get::<napi::JsString>(1)?.into_utf8()?.as_str()?.to_string();
    let format_either = ctx.try_get::<napi::JsString>(2)?;
    let format = match either_to_option(format_either) {
        Some(s) => s.into_utf8()?.as_str()?.to_string(),
        None => "png".to_string(),
    };
    let manager = get_manager();
    let ok = manager.lock().export_mosaic(session_id, &file_path, &format);
    ctx.env.get_boolean(ok)
}
