use nalgebra::{Matrix3, Vector2, Vector3};
use rand::seq::SliceRandom;
use std::time::Instant;

type Vec2 = Vector2<f64>;
type Mat3 = Matrix3<f64>;

pub const MIN_INLIER_RATIO: f64 = 0.15;
pub const MAX_RANSAC_ITERS: usize = 500;
pub const RANSAC_TIME_BUDGET_MS: u128 = 50;

pub fn estimate_homography_dlt(src: &[Vec2], dst: &[Vec2]) -> Option<Mat3> {
    if src.len() < 4 || dst.len() < 4 || src.len() != dst.len() {
        return None;
    }
    let n = src.len();
    let mut a: Vec<f64> = Vec::with_capacity(n * 2 * 9);

    for i in 0..n {
        let x = src[i].x;
        let y = src[i].y;
        let u = dst[i].x;
        let v = dst[i].y;
        a.extend_from_slice(&[-x, -y, -1.0, 0.0, 0.0, 0.0, x * u, y * u, u]);
        a.extend_from_slice(&[0.0, 0.0, 0.0, -x, -y, -1.0, x * v, y * v, v]);
    }

    let mat_a = nalgebra::DMatrix::from_row_slice(n * 2, 9, &a);
    let svd = mat_a.svd(true, true);
    let v_t = svd.v_t?;
    let h_vec = v_t.row(8);

    let mut h = [0.0f64; 9];
    for i in 0..9 {
        h[i] = h_vec[i];
    }
    let h33 = h[8];
    if h33.abs() < 1e-10 {
        return None;
    }
    for v in h.iter_mut() {
        *v /= h33;
    }

    Some(Mat3::from_row_slice(&h))
}

pub fn apply_homography(h: &Mat3, p: &Vec2) -> Vec2 {
    let v = Vector3::new(p.x, p.y, 1.0);
    let r = h * v;
    if r.z.abs() < 1e-10 {
        Vec2::new(0.0, 0.0)
    } else {
        Vec2::new(r.x / r.z, r.y / r.z)
    }
}

pub fn compute_reprojection_error(h: &Mat3, src: &[Vec2], dst: &[Vec2]) -> Vec<f64> {
    let mut errors = Vec::with_capacity(src.len());
    for i in 0..src.len() {
        let proj = apply_homography(h, &src[i]);
        let dx = proj.x - dst[i].x;
        let dy = proj.y - dst[i].y;
        errors.push((dx * dx + dy * dy).sqrt());
    }
    errors
}

pub struct RansacResult {
    pub homography: Mat3,
    pub inliers: Vec<usize>,
    pub inlier_ratio: f64,
}

pub fn ransac_homography(
    src: &[Vec2],
    dst: &[Vec2],
    threshold: f64,
    max_iterations: usize,
    confidence: f64,
) -> Option<RansacResult> {
    if src.len() < 8 || src.len() != dst.len() {
        return None;
    }

    let n = src.len();
    if n < 8 {
        return None;
    }

    let mut rng = rand::thread_rng();
    let mut best_inliers: Vec<usize> = Vec::new();
    let indices: Vec<usize> = (0..n).collect();
    let mut iterations = 0usize;
    let actual_iters = max_iterations.min(MAX_RANSAC_ITERS);
    let start = Instant::now();

    while iterations < actual_iters {
        if start.elapsed().as_millis() > RANSAC_TIME_BUDGET_MS {
            break;
        }

        let sample: Vec<usize> = indices
            .choose_multiple(&mut rng, 4)
            .cloned()
            .collect();
        let s_src: Vec<Vec2> = sample.iter().map(|&i| src[i]).collect();
        let s_dst: Vec<Vec2> = sample.iter().map(|&i| dst[i]).collect();

        if let Some(h) = estimate_homography_dlt(&s_src, &s_dst) {
            let mut inliers = Vec::with_capacity(n / 2);
            for i in 0..n {
                let proj = apply_homography_fast(&h, &src[i]);
                let dx = proj.x - dst[i].x;
                let dy = proj.y - dst[i].y;
                if dx * dx + dy * dy <= threshold * threshold {
                    inliers.push(i);
                }
            }

            if inliers.len() > best_inliers.len() {
                best_inliers = inliers;

                let inlier_ratio = best_inliers.len() as f64 / n as f64;
                if inlier_ratio > MIN_INLIER_RATIO && inlier_ratio < 1.0 {
                    let p_no_outlier = 1.0 - inlier_ratio.powf(4.0);
                    if p_no_outlier > 0.0 && p_no_outlier < 1.0 {
                        let needed = ((1.0 - confidence).ln() / p_no_outlier.ln()).ceil() as usize;
                        let max_iters = actual_iters.min(needed.max(10));
                        if iterations >= max_iters.saturating_sub(1) {
                            break;
                        }
                    }
                }
            }
        }
        iterations += 1;
    }

    if best_inliers.len() < 8 {
        return None;
    }

    let inlier_ratio = best_inliers.len() as f64 / n as f64;
    if inlier_ratio < MIN_INLIER_RATIO {
        return None;
    }

    let final_src: Vec<Vec2> = best_inliers.iter().map(|&i| src[i]).collect();
    let final_dst: Vec<Vec2> = best_inliers.iter().map(|&i| dst[i]).collect();
    let final_h = match estimate_homography_dlt(&final_src, &final_dst) {
        Some(h) => h,
        None => return None,
    };

    Some(RansacResult {
        homography: final_h,
        inliers: best_inliers,
        inlier_ratio,
    })
}

#[inline(always)]
fn apply_homography_fast(h: &Mat3, p: &Vec2) -> Vec2 {
    let z = h[(2, 0)] * p.x + h[(2, 1)] * p.y + h[(2, 2)];
    if z.abs() < 1e-10 {
        Vec2::new(0.0, 0.0)
    } else {
        let x = (h[(0, 0)] * p.x + h[(0, 1)] * p.y + h[(0, 2)]) / z;
        let y = (h[(1, 0)] * p.x + h[(1, 1)] * p.y + h[(1, 2)]) / z;
        Vec2::new(x, y)
    }
}

pub fn compose_homographies(a: &Mat3, b: &Mat3) -> Mat3 {
    a * b
}

pub fn invert_homography(h: &Mat3) -> Option<Mat3> {
    let inv = h.try_inverse()?;
    let factor = inv[(2, 2)];
    if factor.abs() < 1e-10 {
        return None;
    }
    Some(inv / factor)
}

pub fn identity_homography() -> Mat3 {
    Mat3::identity()
}
