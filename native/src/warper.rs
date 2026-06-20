use nalgebra::{Matrix3, Vector2, Vector3};

type Vec2 = Vector2<f64>;
type Mat3 = Matrix3<f64>;

pub struct Warper {
    pub width: usize,
    pub height: usize,
}

#[derive(Debug, Clone)]
pub struct WarpedImage {
    pub pixels: Vec<u16>,
    pub offset_x: i32,
    pub offset_y: i32,
    pub width: usize,
    pub height: usize,
}

impl Warper {
    pub fn new() -> Self {
        Self {
            width: 0,
            height: 0,
        }
    }

    pub fn warp_inverse(
        &self,
        src: &[u16],
        src_w: usize,
        src_h: usize,
        h: &Mat3,
    ) -> WarpedImage {
        let corners = [
            Vec2::new(0.0, 0.0),
            Vec2::new(src_w as f64, 0.0),
            Vec2::new(src_w as f64, src_h as f64),
            Vec2::new(0.0, src_h as f64),
        ];

        let transformed: Vec<Vec2> = corners.iter().map(|c| apply_h(h, c)).collect();

        let mut min_x = f64::INFINITY;
        let mut min_y = f64::INFINITY;
        let mut max_x = f64::NEG_INFINITY;
        let mut max_y = f64::NEG_INFINITY;
        for p in &transformed {
            min_x = min_x.min(p.x);
            min_y = min_y.min(p.y);
            max_x = max_x.max(p.x);
            max_y = max_y.max(p.y);
        }

        let offset_x = min_x.floor() as i32;
        let offset_y = min_y.floor() as i32;
        let out_w = ((max_x.ceil() - min_x.floor()) as usize).max(1);
        let out_h = ((max_y.ceil() - min_y.floor()) as usize).max(1);

        let h_inv = invert_h(h).unwrap_or_else(|| Mat3::identity());
        let mut output = vec![0u16; out_w * out_h];

        for y in 0..out_h {
            for x in 0..out_w {
                let dst_p = Vec2::new((x as i32 + offset_x) as f64, (y as i32 + offset_y) as f64);
                let src_p = apply_h(&h_inv, &dst_p);

                let sx = src_p.x;
                let sy = src_p.y;
                if sx < 0.0 || sx >= (src_w - 1) as f64 || sy < 0.0 || sy >= (src_h - 1) as f64 {
                    continue;
                }

                let x0 = sx.floor() as i32;
                let y0 = sy.floor() as i32;
                let x1 = x0 + 1;
                let y1 = y0 + 1;
                let fx = sx - x0 as f64;
                let fy = sy - y0 as f64;

                let ix0 = (x0 as usize).min(src_w - 1);
                let iy0 = (y0 as usize).min(src_h - 1);
                let ix1 = (x1 as usize).min(src_w - 1);
                let iy1 = (y1 as usize).min(src_h - 1);

                let v00 = src[iy0 * src_w + ix0] as f64;
                let v10 = src[iy0 * src_w + ix1] as f64;
                let v01 = src[iy1 * src_w + ix0] as f64;
                let v11 = src[iy1 * src_w + ix1] as f64;

                let top = v00 * (1.0 - fx) + v10 * fx;
                let bot = v01 * (1.0 - fx) + v11 * fx;
                let val = top * (1.0 - fy) + bot * fy;

                output[y * out_w + x] = val.clamp(0.0, 65535.0) as u16;
            }
        }

        WarpedImage {
            pixels: output,
            offset_x,
            offset_y,
            width: out_w,
            height: out_h,
        }
    }

    pub fn compute_corners_bbox(
        &self,
        src_w: usize,
        src_h: usize,
        h: &Mat3,
    ) -> (i32, i32, usize, usize) {
        let corners = [
            Vec2::new(0.0, 0.0),
            Vec2::new(src_w as f64, 0.0),
            Vec2::new(src_w as f64, src_h as f64),
            Vec2::new(0.0, src_h as f64),
        ];

        let transformed: Vec<Vec2> = corners.iter().map(|c| apply_h(h, c)).collect();

        let mut min_x = f64::INFINITY;
        let mut min_y = f64::INFINITY;
        let mut max_x = f64::NEG_INFINITY;
        let mut max_y = f64::NEG_INFINITY;
        for p in &transformed {
            min_x = min_x.min(p.x);
            min_y = min_y.min(p.y);
            max_x = max_x.max(p.x);
            max_y = max_y.max(p.y);
        }

        let offset_x = min_x.floor() as i32;
        let offset_y = min_y.floor() as i32;
        let out_w = ((max_x.ceil() - min_x.floor()) as usize).max(1);
        let out_h = ((max_y.ceil() - min_y.floor()) as usize).max(1);

        (offset_x, offset_y, out_w, out_h)
    }
}

impl Default for Warper {
    fn default() -> Self {
        Self::new()
    }
}

fn apply_h(h: &Mat3, p: &Vec2) -> Vec2 {
    let v = Vector3::new(p.x, p.y, 1.0);
    let r = h * v;
    if r.z.abs() < 1e-10 {
        Vec2::new(0.0, 0.0)
    } else {
        Vec2::new(r.x / r.z, r.y / r.z)
    }
}

fn invert_h(h: &Mat3) -> Option<Mat3> {
    let inv = h.try_inverse()?;
    let factor = inv[(2, 2)];
    if factor.abs() < 1e-10 {
        return None;
    }
    Some(inv / factor)
}
