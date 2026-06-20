use byteorder::{LittleEndian, ReadBytesExt};
use std::fs::File;
use std::io::{BufReader, Read, Seek, SeekFrom};
use std::path::Path;

#[derive(Debug, Clone)]
pub struct GPSData {
    pub latitude: f64,
    pub longitude: f64,
    pub altitude: f64,
}

#[derive(Debug, Clone)]
pub struct AttitudeData {
    pub roll: f64,
    pub pitch: f64,
    pub yaw: f64,
}

#[derive(Debug, Clone)]
pub struct FrameMetadata {
    pub frame_index: usize,
    pub timestamp: f64,
    pub width: usize,
    pub height: usize,
    pub bit_depth: usize,
    pub gps: GPSData,
    pub attitude: AttitudeData,
    pub temperature_range: (f64, f64),
    pub gain: f32,
    pub offset: f32,
}

#[derive(Debug, Clone)]
pub struct Frame {
    pub metadata: FrameMetadata,
    pub pixels: Vec<u16>,
}

pub struct SeqParser {
    reader: Option<BufReader<File>>,
    pub file_header: Option<SeqFileHeader>,
    pub total_frames: usize,
    current_frame: usize,
    frame_offsets: Vec<u64>,
}

#[derive(Debug, Clone)]
pub struct SeqFileHeader {
    pub magic: [u8; 4],
    pub version: u32,
    pub frame_width: usize,
    pub frame_height: usize,
    pub bit_depth: usize,
    pub frame_rate: f32,
    pub camera_model: String,
    pub lens_model: String,
}

const SEQ_MAGIC: [u8; 4] = [b'I', b'R', b'S', b'Q'];

impl SeqParser {
    pub fn new() -> Self {
        Self {
            reader: None,
            file_header: None,
            total_frames: 0,
            current_frame: 0,
            frame_offsets: Vec::new(),
        }
    }

    pub fn open<P: AsRef<Path>>(&mut self, path: P) -> bool {
        let file = match File::open(path) {
            Ok(f) => f,
            Err(e) => {
                eprintln!("Failed to open SEQ file: {}", e);
                return false;
            }
        };
        let mut reader = BufReader::new(file);

        let mut magic = [0u8; 4];
        if reader.read_exact(&mut magic).is_err() {
            return false;
        }
        if magic != SEQ_MAGIC {
            eprintln!("Invalid SEQ magic bytes");
            return false;
        }

        let version = match reader.read_u32::<LittleEndian>() {
            Ok(v) => v,
            Err(_) => return false,
        };
        let frame_width = match reader.read_u32::<LittleEndian>() {
            Ok(v) => v as usize,
            Err(_) => return false,
        };
        let frame_height = match reader.read_u32::<LittleEndian>() {
            Ok(v) => v as usize,
            Err(_) => return false,
        };
        let bit_depth = match reader.read_u32::<LittleEndian>() {
            Ok(v) => v as usize,
            Err(_) => return false,
        };
        let frame_rate = match reader.read_f32::<LittleEndian>() {
            Ok(v) => v,
            Err(_) => return false,
        };

        let mut cam_buf = [0u8; 32];
        let _ = reader.read_exact(&mut cam_buf);
        let camera_model = String::from_utf8_lossy(
            &cam_buf[..cam_buf.iter().position(|&b| b == 0).unwrap_or(32)],
        )
        .to_string();

        let mut lens_buf = [0u8; 32];
        let _ = reader.read_exact(&mut lens_buf);
        let lens_model = String::from_utf8_lossy(
            &lens_buf[..lens_buf.iter().position(|&b| b == 0).unwrap_or(32)],
        )
        .to_string();

        let total_frames = match reader.read_u32::<LittleEndian>() {
            Ok(v) => v as usize,
            Err(_) => return false,
        };

        let mut offsets = Vec::with_capacity(total_frames);
        for _ in 0..total_frames {
            match reader.read_u64::<LittleEndian>() {
                Ok(off) => offsets.push(off),
                Err(_) => return false,
            }
        }

        self.file_header = Some(SeqFileHeader {
            magic,
            version,
            frame_width,
            frame_height,
            bit_depth,
            frame_rate,
            camera_model,
            lens_model,
        });
        self.total_frames = total_frames;
        self.current_frame = 0;
        self.frame_offsets = offsets;
        self.reader = Some(reader);
        true
    }

    pub fn read_next_frame(&mut self) -> Option<Frame> {
        if self.current_frame >= self.total_frames {
            return None;
        }
        let idx = self.current_frame;
        self.current_frame += 1;
        self.read_frame_at(idx)
    }

    pub fn read_frame_at(&mut self, index: usize) -> Option<Frame> {
        if index >= self.total_frames {
            return None;
        }
        let reader = self.reader.as_mut()?;
        let offset = self.frame_offsets[index];
        if reader.seek(SeekFrom::Start(offset)).is_err() {
            return None;
        }

        let timestamp = reader.read_f64::<LittleEndian>().ok()?;
        let lat = reader.read_f64::<LittleEndian>().ok()?;
        let lon = reader.read_f64::<LittleEndian>().ok()?;
        let alt = reader.read_f64::<LittleEndian>().ok()?;
        let roll = reader.read_f64::<LittleEndian>().ok()?;
        let pitch = reader.read_f64::<LittleEndian>().ok()?;
        let yaw = reader.read_f64::<LittleEndian>().ok()?;
        let t_min = reader.read_f32::<LittleEndian>().ok()? as f64;
        let t_max = reader.read_f32::<LittleEndian>().ok()? as f64;
        let gain = reader.read_f32::<LittleEndian>().ok()?;
        let offset_val = reader.read_f32::<LittleEndian>().ok()?;

        let header = self.file_header.as_ref()?;
        let w = header.frame_width;
        let h = header.frame_height;
        let pixel_count = w * h;
        let mut pixels = vec![0u16; pixel_count];

        if header.bit_depth <= 8 {
            let mut buf = vec![0u8; pixel_count];
            reader.read_exact(&mut buf).ok()?;
            for (i, &b) in buf.iter().enumerate() {
                pixels[i] = b as u16;
            }
        } else {
            let mut buf = vec![0u8; pixel_count * 2];
            reader.read_exact(&mut buf).ok()?;
            for i in 0..pixel_count {
                pixels[i] = u16::from_le_bytes([buf[i * 2], buf[i * 2 + 1]]);
            }
        }

        Some(Frame {
            metadata: FrameMetadata {
                frame_index: index,
                timestamp,
                width: w,
                height: h,
                bit_depth: header.bit_depth,
                gps: GPSData {
                    latitude: lat,
                    longitude: lon,
                    altitude: alt,
                },
                attitude: AttitudeData { roll, pitch, yaw },
                temperature_range: (t_min, t_max),
                gain,
                offset: offset_val,
            },
            pixels,
        })
    }

    pub fn get_frame_count(&self) -> usize {
        self.total_frames
    }

    pub fn get_current_index(&self) -> usize {
        self.current_frame
    }

    pub fn pixel_to_temp(&self, metadata: &FrameMetadata, pixel: u16) -> f64 {
        let (t_min, t_max) = metadata.temperature_range;
        let max_val = (1u32 << metadata.bit_depth) - 1;
        let ratio = pixel as f64 / max_val as f64;
        t_min + ratio * (t_max - t_min)
    }
}

impl Default for SeqParser {
    fn default() -> Self {
        Self::new()
    }
}
