use crate::colormap::{self, pixel_to_temperature_calibrated};
use crate::features::{
    DescriptorMatcher, FeatureExtractor, FeatureSet, FeatureType, matches_to_points,
};
use crate::homography::{self, identity_homography};
use crate::mosaic::Mosaic;
use crate::seq_parser::{FrameMetadata, SeqParser};
use crate::warper::Warper;
use image::{ImageEncoder, codecs::png::PngEncoder, codecs::tiff::TiffEncoder, ColorType};
use nalgebra::Matrix3;
use std::collections::HashMap;
use std::time::Instant;

type Mat3 = Matrix3<f64>;

pub struct Session {
    pub parser: SeqParser,
    pub extractor: FeatureExtractor,
    pub matcher: DescriptorMatcher,
    pub warper: Warper,
    pub mosaic: Mosaic,
    pub prev_features: Option<FeatureSet>,
    pub accumulated_h: Mat3,
    pub frame_metadatas: Vec<FrameMetadata>,
    pub processed_frames: usize,
    pub ransac_threshold: f64,
    pub last_feature_matches: usize,
    pub last_inlier_ratio: f64,
    pub colormap_min: f64,
    pub colormap_max: f64,
    pub process_start: Option<Instant>,
    pub fps_frames: usize,
    pub fps: f64,
}

impl Session {
    pub fn new(ft: FeatureType, max_feat: usize, ratio: f32, ransac_t: f64) -> Self {
        Self {
            parser: SeqParser::new(),
            extractor: FeatureExtractor::new(ft, max_feat),
            matcher: DescriptorMatcher::new(ratio),
            warper: Warper::new(),
            mosaic: Mosaic::new(),
            prev_features: None,
            accumulated_h: identity_homography(),
            frame_metadatas: Vec::new(),
            processed_frames: 0,
            ransac_threshold: ransac_t,
            last_feature_matches: 0,
            last_inlier_ratio: 0.0,
            colormap_min: -20.0,
            colormap_max: 600.0,
            process_start: None,
            fps_frames: 0,
            fps: 0.0,
        }
    }
}

pub struct SessionManager {
    sessions: HashMap<usize, Session>,
    next_id: usize,
}

pub struct ProcessFrameResult {
    pub success: bool,
    pub frame_index: i32,
    pub feature_matches: usize,
    pub inlier_ratio: f64,
    pub message: String,
    pub metadata: Option<FrameMetadata>,
}

pub struct SessionStats {
    pub total_frames: usize,
    pub processed_frames: usize,
    pub mosaic_width: usize,
    pub mosaic_height: usize,
    pub fps: f64,
    pub feature_matches: usize,
    pub inlier_ratio: f64,
}

impl SessionManager {
    pub fn new() -> Self {
        Self {
            sessions: HashMap::new(),
            next_id: 1,
        }
    }

    pub fn create_session(
        &mut self,
        ft: FeatureType,
        max_feat: usize,
        ratio: f32,
        ransac_t: f64,
    ) -> usize {
        let id = self.next_id;
        self.next_id += 1;
        self.sessions.insert(id, Session::new(ft, max_feat, ratio, ransac_t));
        id
    }

    pub fn destroy_session(&mut self, id: usize) {
        self.sessions.remove(&id);
    }

    pub fn open_seq_stream(&mut self, id: usize, path: &str) -> bool {
        let sess = match self.sessions.get_mut(&id) {
            Some(s) => s,
            None => return false,
        };
        sess.process_start = Some(Instant::now());
        sess.parser.open(path)
    }

    pub fn process_next_frame(&mut self, id: usize) -> ProcessFrameResult {
        let sess = match self.sessions.get_mut(&id) {
            Some(s) => s,
            None => {
                return ProcessFrameResult {
                    success: false,
                    frame_index: -1,
                    feature_matches: 0,
                    inlier_ratio: 0.0,
                    message: "Session not found".to_string(),
                    metadata: None,
                };
            }
        };

        let frame = match sess.parser.read_next_frame() {
            Some(f) => f,
            None => {
                return ProcessFrameResult {
                    success: false,
                    frame_index: sess.processed_frames as i32,
                    feature_matches: 0,
                    inlier_ratio: 0.0,
                    message: "No more frames".to_string(),
                    metadata: None,
                };
            }
        };

        let w = frame.metadata.width;
        let h = frame.metadata.height;
        let curr_features = sess.extractor.detect_and_compute(&frame.pixels, w, h);

        let mut pair_h: Option<Mat3> = None;
        let mut num_matches = 0usize;
        let mut inlier_ratio = 0.0;

        if let Some(prev) = &sess.prev_features {
            let knn = sess.matcher.knn_match(&curr_features, prev, 2);
            let good = sess.matcher.ratio_test(&knn);
            num_matches = good.len();
            if good.len() >= 4 {
                let (src, dst) = matches_to_points(&good, &curr_features, prev);
                if let Some(ransac) = homography::ransac_homography(
                    &src, &dst, sess.ransac_threshold, 1000, 0.99,
                ) {
                    pair_h = Some(ransac.homography);
                    inlier_ratio = ransac.inlier_ratio;
                }
            }
        }

        let frame_h = if let Some(h_mat) = pair_h {
            sess.accumulated_h = sess.accumulated_h * h_mat;
            sess.accumulated_h
        } else {
            sess.accumulated_h
        };

        let warped = sess.warper.warp_inverse(&frame.pixels, w, h, &frame_h);
        sess.mosaic.blend(&warped);

        sess.prev_features = Some(curr_features);
        sess.frame_metadatas.push(frame.metadata.clone());
        sess.processed_frames += 1;
        sess.last_feature_matches = num_matches;
        sess.last_inlier_ratio = inlier_ratio;
        sess.fps_frames += 1;

        if let Some(start) = sess.process_start {
            let elapsed = start.elapsed().as_secs_f64();
            if elapsed > 0.5 {
                sess.fps = sess.fps_frames as f64 / elapsed;
            }
        }

        ProcessFrameResult {
            success: true,
            frame_index: frame.metadata.frame_index as i32,
            feature_matches: num_matches,
            inlier_ratio,
            message: "Frame processed".to_string(),
            metadata: Some(frame.metadata),
        }
    }

    pub fn get_frame_metadata(&self, id: usize, idx: usize) -> Option<FrameMetadata> {
        let sess = self.sessions.get(&id)?;
        sess.frame_metadatas.get(idx).cloned()
    }

    pub fn get_mosaic_data(&self, id: usize) -> (Vec<u8>, usize, usize, f64, f64) {
        let sess = match self.sessions.get(&id) {
            Some(s) => s,
            None => return (Vec::new(), 0, 0, 0.0, 0.0),
        };
        let raw = sess.mosaic.get_raw_bytes();
        (raw, sess.mosaic.width, sess.mosaic.height, sess.colormap_min, sess.colormap_max)
    }

    pub fn get_mosaic_image(
        &self,
        id: usize,
        colormap_name: &str,
    ) -> (Vec<u8>, usize, usize, f64, f64) {
        let sess = match self.sessions.get(&id) {
            Some(s) => s,
            None => return (Vec::new(), 0, 0, 0.0, 0.0),
        };
        let rgba = sess.mosaic.get_rgba(colormap_name, sess.colormap_min, sess.colormap_max);
        (rgba, sess.mosaic.width, sess.mosaic.height, sess.colormap_min, sess.colormap_max)
    }

    pub fn get_session_stats(&self, id: usize) -> SessionStats {
        let sess = match self.sessions.get(&id) {
            Some(s) => s,
            None => {
                return SessionStats {
                    total_frames: 0,
                    processed_frames: 0,
                    mosaic_width: 0,
                    mosaic_height: 0,
                    fps: 0.0,
                    feature_matches: 0,
                    inlier_ratio: 0.0,
                };
            }
        };
        SessionStats {
            total_frames: sess.parser.get_frame_count(),
            processed_frames: sess.processed_frames,
            mosaic_width: sess.mosaic.width,
            mosaic_height: sess.mosaic.height,
            fps: sess.fps,
            feature_matches: sess.last_feature_matches,
            inlier_ratio: sess.last_inlier_ratio,
        }
    }

    pub fn reset_mosaic(&mut self, id: usize) {
        if let Some(sess) = self.sessions.get_mut(&id) {
            sess.mosaic.reset();
            sess.accumulated_h = identity_homography();
            sess.prev_features = None;
            sess.processed_frames = 0;
            sess.frame_metadatas.clear();
            sess.process_start = Some(Instant::now());
            sess.fps_frames = 0;
            sess.fps = 0.0;
        }
    }

    pub fn pixel_to_temperature(&self, id: usize, pixel: u16) -> f64 {
        let sess = match self.sessions.get(&id) {
            Some(s) => s,
            None => return pixel as f64,
        };
        if let Some(meta) = sess.frame_metadatas.last() {
            pixel_to_temperature_calibrated(
                pixel, meta.bit_depth,
                meta.temperature_range.0, meta.temperature_range.1,
                meta.gain, meta.offset,
            )
        } else {
            pixel as f64 / 16383.0 * 600.0 - 20.0
        }
    }

    pub fn set_colormap_range(&mut self, id: usize, min_t: f64, max_t: f64) {
        if let Some(sess) = self.sessions.get_mut(&id) {
            sess.colormap_min = min_t;
            sess.colormap_max = max_t;
        }
    }

    pub fn export_mosaic(&self, id: usize, file_path: &str, format: &str) -> bool {
        let sess = match self.sessions.get(&id) {
            Some(s) => s,
            None => return false,
        };
        if sess.mosaic.width == 0 || sess.mosaic.height == 0 {
            return false;
        }
        let rgba = sess.mosaic.get_rgba("iron", sess.colormap_min, sess.colormap_max);
        let w = sess.mosaic.width as u32;
        let h = sess.mosaic.height as u32;

        let file = match std::fs::File::create(file_path) {
            Ok(f) => f,
            Err(_) => return false,
        };
        let writer = std::io::BufWriter::new(file);

        let result = match format.to_lowercase().as_str() {
            "tiff" | "tif" => {
                let enc = TiffEncoder::new(writer);
                enc.write_image(&rgba, w, h, ColorType::Rgba8.into()).is_ok()
            }
            _ => {
                let enc = PngEncoder::new(writer);
                enc.write_image(&rgba, w, h, ColorType::Rgba8.into()).is_ok()
            }
        };
        result
    }
}

impl Default for SessionManager {
    fn default() -> Self {
        Self::new()
    }
}
