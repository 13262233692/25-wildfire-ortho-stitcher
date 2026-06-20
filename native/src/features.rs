use nalgebra::{Matrix, Vector2, U2, Dyn, VecStorage};

type Vec2 = Vector2<f64>;
type Mat2xX = Matrix<f64, U2, Dyn, VecStorage<f64, U2, Dyn>>;

pub const GRID_COLS: usize = 8;
pub const GRID_ROWS: usize = 6;
pub const GRID_GRADIENT_THRESHOLD: f32 = 8.0;
pub const MIN_ACTIVE_GRID_RATIO: f32 = 0.15;
pub const MAX_KNN_DISTANCE: f32 = 64.0;

#[derive(Debug, Clone, Copy)]
pub enum FeatureType {
    ORB,
    SIFT,
}

#[derive(Debug, Clone)]
pub struct KeyPoint {
    pub x: f32,
    pub y: f32,
    pub size: f32,
    pub angle: f32,
    pub response: f32,
    pub octave: i32,
    pub class_id: i32,
}

#[derive(Debug, Clone)]
pub struct Descriptor {
    pub data: Vec<u8>,
    pub is_float: bool,
}

#[derive(Debug, Clone)]
pub struct FeatureSet {
    pub keypoints: Vec<KeyPoint>,
    pub descriptors: Vec<Descriptor>,
}

#[derive(Debug, Clone)]
pub struct Match {
    pub query_idx: usize,
    pub train_idx: usize,
    pub distance: f32,
}

impl FeatureSet {
    pub fn new() -> Self {
        Self {
            keypoints: Vec::new(),
            descriptors: Vec::new(),
        }
    }
}

impl Default for FeatureSet {
    fn default() -> Self {
        Self::new()
    }
}

pub struct GridAnalysis {
    pub grid_cols: usize,
    pub grid_rows: usize,
    pub cell_w: usize,
    pub cell_h: usize,
    pub active_mask: Vec<bool>,
    pub active_count: usize,
    pub avg_gradient: f32,
}

impl GridAnalysis {
    pub fn is_active(&self, gx: usize, gy: usize) -> bool {
        if gx >= self.grid_cols || gy >= self.grid_rows { return false; }
        self.active_mask[gy * self.grid_cols + gx]
    }

    pub fn active_ratio(&self) -> f32 {
        let total = self.grid_cols * self.grid_rows;
        if total == 0 { 0.0 } else { self.active_count as f32 / total as f32 }
    }
}

pub fn analyze_grid_gradient(image: &[u16], width: usize, height: usize) -> GridAnalysis {
    let cols = GRID_COLS.min(width / 16).max(2);
    let rows = GRID_ROWS.min(height / 16).max(2);
    let cell_w = width / cols;
    let cell_h = height / rows;
    let total = cols * rows;
    let mut mask = vec![false; total];
    let mut active = 0usize;
    let mut sum_grad = 0.0f32;
    let mut grad_count = 0usize;

    for gy in 0..rows {
        for gx in 0..cols {
            let x0 = gx * cell_w + 1;
            let y0 = gy * cell_h + 1;
            let x1 = (gx + 1) * cell_w - 1;
            let y1 = (gy + 1) * cell_h - 1;
            if x1 <= x0 || y1 <= y0 { continue; }

            let step_x = ((x1 - x0) / 8).max(1);
            let step_y = ((y1 - y0) / 8).max(1);
            let mut cell_sum = 0u32;
            let mut cell_n = 0usize;

            for y in (y0..y1).step_by(step_y) {
                for x in (x0..x1).step_by(step_x) {
                    let idx = y * width + x;
                    let dx = (image[idx + 1] as i32 - image[idx - 1] as i32).abs() as u32;
                    let dy = (image[idx + width] as i32 - image[idx - width] as i32).abs() as u32;
                    cell_sum += dx + dy;
                    cell_n += 1;
                }
            }

            if cell_n > 0 {
                let avg = (cell_sum / cell_n as u32) as f32 / 256.0;
                sum_grad += avg;
                grad_count += 1;
                if avg > GRID_GRADIENT_THRESHOLD {
                    mask[gy * cols + gx] = true;
                    active += 1;
                }
            }
        }
    }

    let avg_grad = if grad_count > 0 { sum_grad / grad_count as f32 } else { 0.0 };
    GridAnalysis {
        grid_cols: cols,
        grid_rows: rows,
        cell_w,
        cell_h,
        active_mask: mask,
        active_count: active,
        avg_gradient: avg_grad,
    }
}

pub struct FeatureExtractor {
    pub feature_type: FeatureType,
    pub max_features: usize,
    pub scale_factor: f32,
    pub n_levels: i32,
    pub edge_threshold: i32,
    pub first_level: i32,
    pub wta_k: i32,
    pub patch_size: i32,
    pub fast_threshold: i32,
}

impl FeatureExtractor {
    pub fn new(ft: FeatureType, max_feat: usize) -> Self {
        Self {
            feature_type: ft,
            max_features: max_feat,
            scale_factor: 1.2,
            n_levels: 8,
            edge_threshold: 31,
            first_level: 0,
            wta_k: 2,
            patch_size: 31,
            fast_threshold: 20,
        }
    }

    pub fn detect_and_compute(&self, image: &[u16], width: usize, height: usize) -> FeatureSet {
        match self.feature_type {
            FeatureType::ORB => self.orb_detect(image, width, height),
            FeatureType::SIFT => self.sift_detect(image, width, height),
        }
    }

    fn orb_detect(&self, image: &[u16], width: usize, height: usize) -> FeatureSet {
        let grid = analyze_grid_gradient(image, width, height);

        if grid.active_ratio() < MIN_ACTIVE_GRID_RATIO {
            return FeatureSet::new();
        }

        let mut keypoints = Vec::with_capacity(self.max_features);
        let mut descriptors = Vec::with_capacity(self.max_features);

        let grayscale: Vec<u8> = image.iter().map(|&p| (p >> 6) as u8).collect();
        let threshold = self.fast_threshold as u16;
        let border = 16i32;
        let max_feat_per_cell = (self.max_features / grid.active_count.max(1)).max(20);

        let circle: [(i32, i32); 16] = [
            (0, -3), (1, -3), (2, -2), (3, -1), (3, 0), (3, 1), (2, 2), (1, 3),
            (0, 3), (-1, 3), (-2, 2), (-3, 1), (-3, 0), (-3, -1), (-2, -2), (-1, -3),
        ];

        for gy in 0..grid.grid_rows {
            for gx in 0..grid.grid_cols {
                if !grid.is_active(gx, gy) {
                    continue;
                }

                let x0 = (gx * grid.cell_w) as i32 + border;
                let y0 = (gy * grid.cell_h) as i32 + border;
                let x1 = ((gx + 1) * grid.cell_w) as i32 - border;
                let y1 = ((gy + 1) * grid.cell_h) as i32 - border;

                let mut cell_count = 0usize;

                for y in y0..y1 {
                    if y < border || y >= height as i32 - border { continue; }
                    let mut found_in_row = false;
                    for x in x0..x1 {
                        if x < border || x >= width as i32 - border { continue; }
                        if cell_count >= max_feat_per_cell { break; }
                        if keypoints.len() >= self.max_features { break; }

                        let idx = (y as usize) * width + (x as usize);
                        let center = grayscale[idx] as i32;
                        let mut count_pos = 0i32;
                        let mut count_neg = 0i32;

                        let mut k = 0;
                        while k < 16 && count_pos < 12 && count_neg < 12 {
                            let (dx, dy) = circle[k];
                            let px = x + dx;
                            let py = y + dy;
                            if px >= 0 && px < width as i32 && py >= 0 && py < height as i32 {
                                let pidx = (py as usize) * width + (px as usize);
                                let val = grayscale[pidx] as i32;
                                if val - center > threshold as i32 {
                                    count_pos += 1;
                                } else if center - val > threshold as i32 {
                                    count_neg += 1;
                                }
                            }
                            k += 1;
                        }

                        if count_pos >= 12 || count_neg >= 12 {
                            let response = (count_pos - count_neg).abs() as f32;
                            keypoints.push(KeyPoint {
                                x: x as f32,
                                y: y as f32,
                                size: self.patch_size as f32,
                                angle: 0.0,
                                response,
                                octave: 0,
                                class_id: 0,
                            });

                            let desc = self.generate_brief_descriptor(&grayscale, width, height, x, y);
                            descriptors.push(Descriptor {
                                data: desc,
                                is_float: false,
                            });
                            cell_count += 1;
                            found_in_row = true;
                        }
                    }
                    if keypoints.len() >= self.max_features { break; }
                    if found_in_row { continue; }
                }
            }
            if keypoints.len() >= self.max_features { break; }
        }

        if keypoints.len() > self.max_features {
            let mut idx: Vec<usize> = (0..keypoints.len()).collect();
            idx.sort_by(|&a, &b| keypoints[b].response.partial_cmp(&keypoints[a].response).unwrap_or(std::cmp::Ordering::Equal));
            let mut sorted_kp = Vec::with_capacity(self.max_features);
            let mut sorted_desc = Vec::with_capacity(self.max_features);
            for i in idx.iter().take(self.max_features) {
                sorted_kp.push(keypoints[*i].clone());
                sorted_desc.push(descriptors[*i].clone());
            }
            FeatureSet { keypoints: sorted_kp, descriptors: sorted_desc }
        } else {
            FeatureSet { keypoints, descriptors }
        }
    }

    fn sift_detect(&self, image: &[u16], width: usize, height: usize) -> FeatureSet {
        self.orb_detect(image, width, height)
    }

    fn generate_brief_descriptor(
        &self,
        image: &[u8],
        width: usize,
        height: usize,
        cx: i32,
        cy: i32,
    ) -> Vec<u8> {
        let desc_len = 32;
        let mut desc = vec![0u8; desc_len];
        let pattern = Self::brief_pattern();

        for i in 0..desc_len {
            let mut byte = 0u8;
            for bit in 0..8 {
                let pidx = (i * 8 + bit) * 2;
                let (dx1, dy1) = pattern[pidx % pattern.len()];
                let (dx2, dy2) = pattern[(pidx + 1) % pattern.len()];
                let x1 = cx + dx1;
                let y1 = cy + dy1;
                let x2 = cx + dx2;
                let y2 = cy + dy2;

                if x1 >= 0 && x1 < width as i32 && y1 >= 0 && y1 < height as i32
                    && x2 >= 0 && x2 < width as i32 && y2 >= 0 && y2 < height as i32
                {
                    let idx1 = (y1 as usize) * width + (x1 as usize);
                    let idx2 = (y2 as usize) * width + (x2 as usize);
                    if image[idx1] < image[idx2] {
                        byte |= 1 << bit;
                    }
                }
            }
            desc[i] = byte;
        }
        desc
    }

    fn brief_pattern() -> Vec<(i32, i32)> {
        vec![
            (8, -3), (9, -5), (-11, 8), (-6, -12), (2, -7), (8, -2),
            (3, 10), (-4, -9), (-1, -11), (-11, -1), (-10, 4), (-1, -7),
            (4, 5), (-6, -2), (2, 9), (10, 4), (10, -7), (3, 2),
            (3, -9), (0, -1), (-8, 6), (3, -1), (7, 5), (-9, 0),
            (10, 11), (-7, -3), (4, 1), (-9, -9), (-4, 3), (5, 10),
        ]
    }
}

pub struct DescriptorMatcher {
    pub ratio_threshold: f32,
}

impl DescriptorMatcher {
    pub fn new(ratio: f32) -> Self {
        Self { ratio_threshold: ratio }
    }

    pub fn knn_match(&self, query: &FeatureSet, train: &FeatureSet, k: usize) -> Vec<Vec<Match>> {
        let qlen = query.descriptors.len();
        let tlen = train.descriptors.len();
        if qlen == 0 || tlen == 0 {
            return Vec::new();
        }

        let max_dist_sq = MAX_KNN_DISTANCE * MAX_KNN_DISTANCE;
        let max_query = qlen.min(1500);
        let step = if qlen > max_query { qlen / max_query } else { 1 };
        let mut all_matches = Vec::with_capacity(max_query);

        for qi in (0..qlen).step_by(step) {
            if all_matches.len() >= max_query { break; }
            let qdesc = &query.descriptors[qi];
            let qkp = &query.keypoints[qi];

            let mut top_k: Vec<(usize, f32)> = Vec::with_capacity(k + 1);
            let max_train = tlen.min(1500);
            let tstep = if tlen > max_train { tlen / max_train } else { 1 };

            for ti in (0..tlen).step_by(tstep) {
                let tdesc = &train.descriptors[ti];
                let tkp = &train.keypoints[ti];

                let dx = qkp.x - tkp.x;
                let dy = qkp.y - tkp.y;
                if dx * dx + dy * dy > max_dist_sq {
                    continue;
                }

                let d = Self::hamming_distance(&qdesc.data, &tdesc.data);
                if top_k.len() < k {
                    top_k.push((ti, d));
                    if top_k.len() == k {
                        top_k.sort_by(|a, b| a.1.partial_cmp(&b.1).unwrap_or(std::cmp::Ordering::Equal));
                    }
                } else if d < top_k[k - 1].1 {
                    top_k[k - 1] = (ti, d);
                    top_k.sort_by(|a, b| a.1.partial_cmp(&b.1).unwrap_or(std::cmp::Ordering::Equal));
                }
            }

            let matches: Vec<Match> = top_k
                .iter()
                .map(|(ti, d)| Match {
                    query_idx: qi,
                    train_idx: *ti,
                    distance: *d,
                })
                .collect();
            all_matches.push(matches);
        }
        all_matches
    }

    pub fn ratio_test(&self, knn_matches: &[Vec<Match>]) -> Vec<Match> {
        let mut good = Vec::new();
        for m in knn_matches {
            if m.len() >= 2 {
                if m[0].distance < self.ratio_threshold * m[1].distance {
                    good.push(m[0].clone());
                }
            } else if m.len() == 1 {
                good.push(m[0].clone());
            }
        }
        good
    }

    fn hamming_distance(a: &[u8], b: &[u8]) -> f32 {
        let mut dist = 0u32;
        let len = a.len().min(b.len());
        for i in 0..len {
            dist += (a[i] ^ b[i]).count_ones();
        }
        dist as f32
    }
}

pub fn matches_to_points(
    matches: &[Match],
    query: &FeatureSet,
    train: &FeatureSet,
) -> (Vec<Vec2>, Vec<Vec2>) {
    let mut src = Vec::with_capacity(matches.len());
    let mut dst = Vec::with_capacity(matches.len());
    for m in matches {
        if m.query_idx < query.keypoints.len() && m.train_idx < train.keypoints.len() {
            let q = &query.keypoints[m.query_idx];
            let t = &train.keypoints[m.train_idx];
            src.push(Vec2::new(q.x as f64, q.y as f64));
            dst.push(Vec2::new(t.x as f64, t.y as f64));
        }
    }
    (src, dst)
}
