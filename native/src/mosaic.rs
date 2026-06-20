use crate::colormap;
use crate::warper::WarpedImage;

pub struct Mosaic {
    pub buffer: Vec<u16>,
    pub weight: Vec<f32>,
    pub width: usize,
    pub height: usize,
    pub offset_x: i32,
    pub offset_y: i32,
    pub temp_min: f64,
    pub temp_max: f64,
}

impl Mosaic {
    pub fn new() -> Self {
        Self {
            buffer: Vec::new(),
            weight: Vec::new(),
            width: 0,
            height: 0,
            offset_x: 0,
            offset_y: 0,
            temp_min: 25.0,
            temp_max: 500.0,
        }
    }

    pub fn ensure_size(&mut self, req_offset_x: i32, req_offset_y: i32, req_w: usize, req_h: usize) {
        if self.width == 0 {
            self.width = req_w;
            self.height = req_h;
            self.offset_x = req_offset_x;
            self.offset_y = req_offset_y;
            self.buffer = vec![0u16; req_w * req_h];
            self.weight = vec![0.0f32; req_w * req_h];
            return;
        }

        let new_off_x = self.offset_x.min(req_offset_x);
        let new_off_y = self.offset_y.min(req_offset_y);
        let req_end_x = req_offset_x + req_w as i32;
        let req_end_y = req_offset_y + req_h as i32;
        let cur_end_x = self.offset_x + self.width as i32;
        let cur_end_y = self.offset_y + self.height as i32;
        let new_end_x = cur_end_x.max(req_end_x);
        let new_end_y = cur_end_y.max(req_end_y);
        let new_w = (new_end_x - new_off_x) as usize;
        let new_h = (new_end_y - new_off_y) as usize;

        if new_w == self.width && new_h == self.height
            && new_off_x == self.offset_x && new_off_y == self.offset_y {
            return;
        }

        let mut new_buf = vec![0u16; new_w * new_h];
        let mut new_wt = vec![0.0f32; new_w * new_h];

        for y in 0..self.height {
            let src_row = y * self.width;
            let dst_y = y + (self.offset_y - new_off_y) as usize;
            let dst_row = dst_y * new_w;
            let dst_x_start = (self.offset_x - new_off_x) as usize;
            for x in 0..self.width {
                let src_idx = src_row + x;
                let dst_idx = dst_row + dst_x_start + x;
                new_buf[dst_idx] = self.buffer[src_idx];
                new_wt[dst_idx] = self.weight[src_idx];
            }
        }

        self.buffer = new_buf;
        self.weight = new_wt;
        self.width = new_w;
        self.height = new_h;
        self.offset_x = new_off_x;
        self.offset_y = new_off_y;
    }

    pub fn blend(&mut self, warped: &WarpedImage) {
        self.ensure_size(warped.offset_x, warped.offset_y, warped.width, warped.height);

        let base_x = (warped.offset_x - self.offset_x) as usize;
        let base_y = (warped.offset_y - self.offset_y) as usize;
        let center_x = warped.width as f32 / 2.0;
        let center_y = warped.height as f32 / 2.0;
        let max_dist = (center_x * center_x + center_y * center_y).sqrt();

        for wy in 0..warped.height {
            let src_row = wy * warped.width;
            let dst_y = base_y + wy;
            if dst_y >= self.height {
                continue;
            }
            let dst_row = dst_y * self.width;
            let dy = wy as f32 - center_y;
            for wx in 0..warped.width {
                let src_idx = src_row + wx;
                let pixel = warped.pixels[src_idx];
                if pixel == 0 {
                    continue;
                }
                let dst_x = base_x + wx;
                if dst_x >= self.width {
                    continue;
                }
                let dst_idx = dst_row + dst_x;
                let dx = wx as f32 - center_x;
                let dist = (dx * dx + dy * dy).sqrt();
                let feather = (1.0 - dist / max_dist).clamp(0.1, 1.0);

                let old_w = self.weight[dst_idx];
                let new_w = feather;
                let total_w = old_w + new_w;
                if old_w <= 0.0 {
                    self.buffer[dst_idx] = pixel;
                } else {
                    let blended = (self.buffer[dst_idx] as f32 * old_w + pixel as f32 * new_w) / total_w;
                    self.buffer[dst_idx] = blended as u16;
                }
                self.weight[dst_idx] = total_w;
            }
        }
    }

    pub fn get_rgba(&self, colormap_name: &str, range_min: f64, range_max: f64) -> Vec<u8> {
        let total = self.width * self.height;
        let mut rgba = vec![0u8; total * 4];
        self.fill_rgba(&mut rgba, colormap_name, range_min, range_max);
        rgba
    }

    pub fn get_rgba_into(&self, out: &mut [u8], colormap_name: &str, range_min: f64, range_max: f64) {
        self.fill_rgba(out, colormap_name, range_min, range_max);
    }

    fn fill_rgba(&self, out: &mut [u8], colormap_name: &str, range_min: f64, range_max: f64) {
        let total = self.width * self.height;
        let out_len = total * 4;
        if out.len() < out_len { return; }
        let map_fn = colormap::get_colormap(colormap_name);

        let min_v = range_min;
        let max_v = range_max;
        let denom = (max_v - min_v).max(1e-6);

        for i in 0..total {
            let val = self.buffer[i];
            let base = i * 4;
            if self.weight[i] <= 0.0 {
                out[base + 3] = 0;
                continue;
            }
            let normalized = ((val as f64 / 16383.0) * 600.0 - min_v) / denom;
            let t = normalized.clamp(0.0, 1.0);
            let (r, g, b) = map_fn(t);
            out[base] = r;
            out[base + 1] = g;
            out[base + 2] = b;
            out[base + 3] = 255;
        }
    }

    pub fn get_raw_bytes(&self) -> Vec<u8> {
        let mut out = Vec::with_capacity(self.buffer.len() * 2);
        for &p in &self.buffer {
            out.extend_from_slice(&p.to_le_bytes());
        }
        out
    }

    pub fn get_raw_bytes_into<'a>(&self, out: &'a mut [u8]) -> &'a [u8] {
        let need = self.buffer.len() * 2;
        if out.len() < need {
            return &out[..0];
        }
        for (i, &p) in self.buffer.iter().enumerate() {
            let bytes = p.to_le_bytes();
            out[i * 2] = bytes[0];
            out[i * 2 + 1] = bytes[1];
        }
        &out[..need]
    }

    pub fn reset(&mut self) {
        self.buffer.clear();
        self.weight.clear();
        self.width = 0;
        self.height = 0;
        self.offset_x = 0;
        self.offset_y = 0;
    }
}

impl Default for Mosaic {
    fn default() -> Self {
        Self::new()
    }
}
