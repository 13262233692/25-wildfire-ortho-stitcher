use nalgebra::{Matrix, Vector2, Vector3, U1, U2, U3, Dyn, VecStorage};

type Vec2 = Vector2<f64>;
type Mat2xX = Matrix<f64, U2, Dyn, VecStorage<f64, U2, Dyn>>;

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
        let mut keypoints = Vec::new();
        let mut descriptors = Vec::new();

        let grayscale: Vec<u8> = image.iter().map(|&p| (p >> 6) as u8).collect();
        let threshold = self.fast_threshold as u16;
        let border = 16i32;

        for y in border..(height as i32 - border) {
            for x in border..(width as i32 - border) {
                if keypoints.len() >= self.max_features {
                    break;
                }
                let idx = (y as usize) * width + (x as usize);
                let center = grayscale[idx] as i32;
                let mut count_pos = 0i32;
                let mut count_neg = 0i32;

                let circle: [(i32, i32); 16] = [
                    (0, -3), (1, -3), (2, -2), (3, -1), (3, 0), (3, 1), (2, 2), (1, 3),
                    (0, 3), (-1, 3), (-2, 2), (-3, 1), (-3, 0), (-3, -1), (-2, -2), (-1, -3),
                ];

                for &(dx, dy) in &circle {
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
                }
            }
        }

        keypoints.sort_by(|a, b| b.response.partial_cmp(&a.response).unwrap_or(std::cmp::Ordering::Equal));
        keypoints.truncate(self.max_features);
        descriptors.truncate(self.max_features);

        FeatureSet { keypoints, descriptors }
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
        let mut all_matches = Vec::with_capacity(query.descriptors.len());
        for (qi, qdesc) in query.descriptors.iter().enumerate() {
            let mut dists: Vec<(usize, f32)> = train
                .descriptors
                .iter()
                .enumerate()
                .map(|(ti, tdesc)| (ti, Self::hamming_distance(&qdesc.data, &tdesc.data)))
                .collect();
            dists.sort_by(|a, b| a.1.partial_cmp(&b.1).unwrap_or(std::cmp::Ordering::Equal));
            let top: Vec<Match> = dists
                .iter()
                .take(k)
                .map(|(ti, d)| Match {
                    query_idx: qi,
                    train_idx: *ti,
                    distance: *d,
                })
                .collect();
            all_matches.push(top);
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
