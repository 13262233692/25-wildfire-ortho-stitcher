use std::f64::consts::PI;

const MIN_SAV: f64 = 500.0;
const MAX_SAV: f64 = 12000.0;

#[derive(Debug, Clone)]
pub struct FuelModel {
    pub id: u8,
    pub name: String,
    pub w0_1h: f64,
    pub w0_10h: f64,
    pub w0_100h: f64,
    pub w0_live_herb: f64,
    pub w0_live_woody: f64,
    pub sav_1h: f64,
    pub sav_10h: f64,
    pub sav_100h: f64,
    pub sav_live_herb: f64,
    pub sav_live_woody: f64,
    pub depth: f64,
    pub mext_dead: f64,
    pub mext_live: f64,
}

pub fn standard_fuel_models() -> Vec<FuelModel> {
    vec![
        FuelModel {
            id: 1, name: "短草草原".into(),
            w0_1h: 0.034, w0_10h: 0.0, w0_100h: 0.0,
            w0_live_herb: 0.0, w0_live_woody: 0.0,
            sav_1h: 6460.0, sav_10h: 358.0, sav_100h: 98.0,
            sav_live_herb: 4500.0, sav_live_woody: 2000.0,
            depth: 0.305, mext_dead: 0.12, mext_live: 0.40,
        },
        FuelModel {
            id: 2, name: "稀疏灌木".into(),
            w0_1h: 0.092, w0_10h: 0.046, w0_100h: 0.023,
            w0_live_herb: 0.0, w0_live_woody: 0.069,
            sav_1h: 6460.0, sav_10h: 358.0, sav_100h: 98.0,
            sav_live_herb: 4500.0, sav_live_woody: 2000.0,
            depth: 0.305, mext_dead: 0.15, mext_live: 0.40,
        },
        FuelModel {
            id: 3, name: "茂密高草".into(),
            w0_1h: 0.069, w0_10h: 0.0, w0_100h: 0.0,
            w0_live_herb: 0.0, w0_live_woody: 0.0,
            sav_1h: 6460.0, sav_10h: 358.0, sav_100h: 98.0,
            sav_live_herb: 4500.0, sav_live_woody: 2000.0,
            depth: 0.762, mext_dead: 0.25, mext_live: 0.40,
        },
        FuelModel {
            id: 4, name: "灌木丛".into(),
            w0_1h: 0.092, w0_10h: 0.046, w0_100h: 0.023,
            w0_live_herb: 0.0, w0_live_woody: 0.230,
            sav_1h: 6460.0, sav_10h: 358.0, sav_100h: 98.0,
            sav_live_herb: 4500.0, sav_live_woody: 2000.0,
            depth: 1.829, mext_dead: 0.20, mext_live: 0.40,
        },
        FuelModel {
            id: 5, name: "灌木/针叶混合".into(),
            w0_1h: 0.046, w0_10h: 0.023, w0_100h: 0.0,
            w0_live_herb: 0.0, w0_live_woody: 0.092,
            sav_1h: 6460.0, sav_10h: 358.0, sav_100h: 98.0,
            sav_live_herb: 4500.0, sav_live_woody: 2000.0,
            depth: 0.610, mext_dead: 0.20, mext_live: 0.40,
        },
        FuelModel {
            id: 6, name: "针叶落叶层".into(),
            w0_1h: 0.069, w0_10h: 0.046, w0_100h: 0.115,
            w0_live_herb: 0.0, w0_live_woody: 0.0,
            sav_1h: 6460.0, sav_10h: 358.0, sav_100h: 98.0,
            sav_live_herb: 4500.0, sav_live_woody: 2000.0,
            depth: 0.076, mext_dead: 0.30, mext_live: 0.40,
        },
        FuelModel {
            id: 7, name: "针叶枯枝层".into(),
            w0_1h: 0.052, w0_10h: 0.086, w0_100h: 0.069,
            w0_live_herb: 0.0, w0_live_woody: 0.0,
            sav_1h: 6460.0, sav_10h: 358.0, sav_100h: 98.0,
            sav_live_herb: 4500.0, sav_live_woody: 2000.0,
            depth: 0.076, mext_dead: 0.25, mext_live: 0.40,
        },
        FuelModel {
            id: 8, name: "密实落叶层".into(),
            w0_1h: 0.069, w0_10h: 0.046, w0_100h: 0.115,
            w0_live_herb: 0.0, w0_live_woody: 0.0,
            sav_1h: 6460.0, sav_10h: 358.0, sav_100h: 98.0,
            sav_live_herb: 4500.0, sav_live_woody: 2000.0,
            depth: 0.076, mext_dead: 0.30, mext_live: 0.40,
        },
        FuelModel {
            id: 9, name: "硬木落叶层".into(),
            w0_1h: 0.134, w0_10h: 0.092, w0_100h: 0.230,
            w0_live_herb: 0.0, w0_live_woody: 0.0,
            sav_1h: 6460.0, sav_10h: 358.0, sav_100h: 98.0,
            sav_live_herb: 4500.0, sav_live_woody: 2000.0,
            depth: 0.076, mext_dead: 0.25, mext_live: 0.40,
        },
        FuelModel {
            id: 10, name: "针叶/灌木混交林".into(),
            w0_1h: 0.069, w0_10h: 0.046, w0_100h: 0.115,
            w0_live_herb: 0.0, w0_live_woody: 0.092,
            sav_1h: 6460.0, sav_10h: 358.0, sav_100h: 98.0,
            sav_live_herb: 4500.0, sav_live_woody: 2000.0,
            depth: 0.305, mext_dead: 0.25, mext_live: 0.40,
        },
        FuelModel {
            id: 11, name: "采伐迹地轻".into(),
            w0_1h: 0.069, w0_10h: 0.207, w0_100h: 0.460,
            w0_live_herb: 0.0, w0_live_woody: 0.0,
            sav_1h: 6460.0, sav_10h: 358.0, sav_100h: 98.0,
            sav_live_herb: 4500.0, sav_live_woody: 2000.0,
            depth: 0.305, mext_dead: 0.15, mext_live: 0.40,
        },
        FuelModel {
            id: 12, name: "采伐迹地中".into(),
            w0_1h: 0.115, w0_10h: 0.437, w0_100h: 0.919,
            w0_live_herb: 0.0, w0_live_woody: 0.0,
            sav_1h: 6460.0, sav_10h: 358.0, sav_100h: 98.0,
            sav_live_herb: 4500.0, sav_live_woody: 2000.0,
            depth: 0.711, mext_dead: 0.20, mext_live: 0.40,
        },
        FuelModel {
            id: 13, name: "采伐迹地重".into(),
            w0_1h: 0.190, w0_10h: 0.690, w0_100h: 1.378,
            w0_live_herb: 0.0, w0_live_woody: 0.0,
            sav_1h: 6460.0, sav_10h: 358.0, sav_100h: 98.0,
            sav_live_herb: 4500.0, sav_live_woody: 2000.0,
            depth: 0.711, mext_dead: 0.25, mext_live: 0.40,
        },
    ]
}

pub fn get_fuel_model(id: u8) -> Option<FuelModel> {
    standard_fuel_models().into_iter().find(|m| m.id == id)
}

#[derive(Debug, Clone)]
pub struct EnvironmentalConditions {
    pub wind_speed: f64,
    pub wind_direction: f64,
    pub slope: f64,
    pub slope_aspect: f64,
    pub m1: f64,
    pub m10: f64,
    pub m100: f64,
    pub mlh: f64,
    pub mlw: f64,
}

impl Default for EnvironmentalConditions {
    fn default() -> Self {
        Self {
            wind_speed: 0.0,
            wind_direction: 0.0,
            slope: 0.0,
            slope_aspect: 0.0,
            m1: 0.05,
            m10: 0.07,
            m100: 0.10,
            mlh: 0.50,
            mlw: 0.60,
        }
    }
}

#[derive(Debug, Clone)]
pub struct RothermelResult {
    pub ros: f64,
    pub ros_max: f64,
    pub ros_back: f64,
    pub flame_length: f64,
    pub fireline_intensity: f64,
    pub spread_direction: f64,
    pub effective_wind: f64,
    pub reaction_intensity: f64,
}

fn calc_sav_weighted(fm: &FuelModel) -> f64 {
    let w_dead = fm.w0_1h + fm.w0_10h + fm.w0_100h;
    let w_live = fm.w0_live_herb + fm.w0_live_woody;
    let w_total = w_dead + w_live;
    if w_total < 1e-10 { return 2000.0; }

    let sav_dead = if w_dead > 1e-10 {
        (fm.w0_1h * fm.sav_1h + fm.w0_10h * fm.sav_10h + fm.w0_100h * fm.sav_100h) / w_dead
    } else { 0.0 };

    let sav_live = if w_live > 1e-10 {
        (fm.w0_live_herb * fm.sav_live_herb + fm.w0_live_woody * fm.sav_live_woody) / w_live
    } else { 0.0 };

    let sav = (w_dead * sav_dead + w_live * sav_live) / w_total;
    sav.clamp(MIN_SAV, MAX_SAV)
}

fn calc_moisture_dead(w1: f64, w10: f64, w100: f64, m1: f64, m10: f64, m100: f64) -> f64 {
    let w_total = w1 + w10 + w100;
    if w_total < 1e-10 { return m1; }
    (w1 * m1 + w10 * m10 + w100 * m100) / w_total
}

fn calc_moisture_live(wlh: f64, wlw: f64, mlh: f64, mlw: f64) -> f64 {
    let w_total = wlh + wlw;
    if w_total < 1e-10 { return mlh; }
    (wlh * mlh + wlw * mlw) / w_total
}

pub fn rothermel_ros(fm: &FuelModel, env: &EnvironmentalConditions) -> RothermelResult {
    let sav = calc_sav_weighted(fm);
    let w_dead = fm.w0_1h + fm.w0_10h + fm.w0_100h;
    let w_live = fm.w0_live_herb + fm.w0_live_woody;
    let w_total = w_dead + w_live;
    let delta = fm.depth;

    let m_dead = calc_moisture_dead(fm.w0_1h, fm.w0_10h, fm.w0_100h, env.m1, env.m10, env.m100);
    let m_live = calc_moisture_live(fm.w0_live_herb, fm.w0_live_woody, env.mlh, env.mlw);

    let mf_dead = m_dead;
    let mx = fm.mext_dead;

    let wn_dead = if mf_dead < mx {
        w_dead * (1.0 - mf_dead / mx).max(0.0)
    } else {
        0.0
    };

    let rho_b = w_total / delta.max(1e-6);
    let beta = rho_b / 32.0;
    let beta_op = 0.20395 * sav.powf(-0.5527);
    let beta_ratio = beta / beta_op.max(1e-6);

    let gamma_m = sav.powf(1.5) * 495.0 * (0.0786 * beta * sav.sqrt()).exp()
        / (485.0 * sav + 5.83 * sav.sqrt()).exp();

    let eta_m = if mf_dead <= mx {
        1.0 - 2.59 * (mf_dead / mx).max(0.0) + 5.11 * (mf_dead / mx).max(0.0).powi(2)
            - 3.52 * (mf_dead / mx).max(0.0).powi(3)
    } else {
        0.0
    };

    let _eta_s = 0.174 * sav.powf(-0.19);

    let c1 = 0.0786 * beta * sav.sqrt();
    let q_ig = 250.0 + 1116.0 * mf_dead;
    let epsilon = 1.0 - (-138.0 / sav).exp();

    let w_live_eff = if w_live > 1e-10 && m_live > 0.0 {
        let ratio = wn_dead / w_live;
        let m_x_live = ratio * mx + 0.01;
        let m_live_adj = m_live.min(m_x_live);
        w_live * (1.0 - m_live_adj / m_x_live).max(0.0)
    } else {
        0.0
    };

    let net_w = wn_dead + w_live_eff;
    let ir = gamma_m * net_w * eta_m * epsilon * c1.exp();

    let xi = (192.0 + 0.2595 * sav).exp() / (192.0 + 7.899 * sav).exp();

    let phi_w = if env.wind_speed > 0.0 {
        let c_w = 0.0131 * beta_ratio.powf(-0.54);
        let b_w = 0.0256 * beta_ratio.powf(-0.54);
        let e_w = 0.715 * beta_ratio.powf(-0.108);
        let umid = env.wind_speed * 0.3048;
        c_w * (umid / umid.max(0.01)).powf(b_w) * umid.powf(e_w)
    } else {
        0.0
    };

    let phi_s = if env.slope > 0.0 {
        let tan_s = (env.slope * PI / 180.0).tan();
        5.275 * beta.powf(-0.3) * tan_s.powi(2)
    } else {
        0.0
    };

    let ros_head = ir * xi * (1.0 + phi_w + phi_s)
        / (rho_b * epsilon * q_ig).max(1e-6);

    let ros_max = ros_head;
    let ros_back = ir * xi / (rho_b * epsilon * q_ig).max(1e-6) * 0.3;

    let c_fl = 0.45 * sav.sqrt();
    let flame_length = c_fl * (ir * 0.3048 / 60.0).sqrt();
    let fireline_intensity = ir * 0.3048 * delta * 60.0;

    let phi_eff = phi_w + phi_s;
    let spread_dir = if phi_eff > 0.0 && env.wind_speed > 0.0 {
        env.wind_direction
    } else if phi_eff > 0.0 {
        env.slope_aspect
    } else {
        0.0
    };

    RothermelResult {
        ros: ros_head.max(0.0),
        ros_max: ros_max.max(0.0),
        ros_back: ros_back.max(0.0),
        flame_length: flame_length.max(0.0),
        fireline_intensity: fireline_intensity.max(0.0),
        spread_direction: spread_dir,
        effective_wind: env.wind_speed,
        reaction_intensity: ir,
    }
}

#[derive(Debug, Clone)]
pub struct FireVertex {
    pub x: f64,
    pub y: f64,
    pub ros: f64,
    pub normal_angle: f64,
}

#[derive(Debug, Clone)]
pub struct FirePerimeter {
    pub vertices: Vec<FireVertex>,
    pub elapsed_minutes: f64,
}

impl FirePerimeter {
    pub fn new() -> Self {
        Self {
            vertices: Vec::new(),
            elapsed_minutes: 0.0,
        }
    }

    pub fn from_fire_point(cx: f64, cy: f64, init_radius: f64) -> Self {
        let n = 36;
        let verts: Vec<FireVertex> = (0..n)
            .map(|i| {
                let angle = 2.0 * PI * i as f64 / n as f64;
                FireVertex {
                    x: cx + init_radius * angle.cos(),
                    y: cy + init_radius * angle.sin(),
                    ros: 0.0,
                    normal_angle: angle,
                }
            })
            .collect();
        Self {
            vertices: verts,
            elapsed_minutes: 0.0,
        }
    }

    pub fn from_fire_line(points: &[(f64, f64)]) -> Self {
        let verts: Vec<FireVertex> = points
            .iter()
            .enumerate()
            .map(|(i, &(px, py))| {
                let n = points.len();
                let prev = if i > 0 { i - 1 } else { n - 1 };
                let next = if i < n - 1 { i + 1 } else { 0 };
                let dx = points[next].0 - points[prev].0;
                let dy = points[next].1 - points[prev].1;
                let angle = dy.atan2(dx) + PI / 2.0;
                FireVertex {
                    x: px,
                    y: py,
                    ros: 0.0,
                    normal_angle: angle,
                }
            })
            .collect();
        Self {
            vertices: verts,
            elapsed_minutes: 0.0,
        }
    }
}

#[derive(Debug, Clone)]
pub struct CriticalFacility {
    pub id: String,
    pub name: String,
    pub x: f64,
    pub y: f64,
    pub facility_type: String,
    pub warning_radius: f64,
}

#[derive(Debug, Clone)]
pub struct SpreadWarning {
    pub facility_id: String,
    pub facility_name: String,
    pub facility_type: String,
    pub distance: f64,
    pub eta_minutes: f64,
    pub severity: String,
}

#[derive(Debug, Clone)]
pub struct SpreadResult {
    pub perimeter: FirePerimeter,
    pub warnings: Vec<SpreadWarning>,
    pub max_ros: f64,
    pub avg_ros: f64,
    pub area_hectares: f64,
}

pub struct FireSpreadEngine {
    fuel_model: FuelModel,
    env: EnvironmentalConditions,
    facilities: Vec<CriticalFacility>,
    perimeters: Vec<FirePerimeter>,
    time_step_minutes: f64,
    max_forecast_minutes: f64,
    max_vertices: usize,
}

impl FireSpreadEngine {
    pub fn new(fuel_model: FuelModel, env: EnvironmentalConditions) -> Self {
        Self {
            fuel_model,
            env,
            facilities: Vec::new(),
            perimeters: Vec::new(),
            time_step_minutes: 1.0,
            max_forecast_minutes: 60.0,
            max_vertices: 500,
        }
    }

    pub fn set_time_step(&mut self, dt: f64) {
        self.time_step_minutes = dt.max(0.1);
    }

    pub fn set_max_forecast(&mut self, minutes: f64) {
        self.max_forecast_minutes = minutes.max(1.0);
    }

    pub fn add_facility(&mut self, f: CriticalFacility) {
        self.facilities.push(f);
    }

    pub fn set_facilities(&mut self, facilities: Vec<CriticalFacility>) {
        self.facilities = facilities;
    }

    pub fn update_environment(&mut self, env: EnvironmentalConditions) {
        self.env = env;
    }

    pub fn fuel_model_ref(&self) -> &FuelModel {
        &self.fuel_model
    }

    pub fn env_ref(&self) -> &EnvironmentalConditions {
        &self.env
    }

    fn compute_ros_at_angle(&self, normal_angle: f64) -> f64 {
        let rr = rothermel_ros(&self.fuel_model, &self.env);

        let wind_rad = self.env.wind_direction * PI / 180.0;
        let angle_diff = normal_angle - wind_rad;
        let cos_diff = angle_diff.cos();

        let wind_factor = if cos_diff > 0.0 {
            1.0 + (rr.ros / rr.ros_back.max(0.001) - 1.0) * cos_diff
        } else {
            1.0 + (rr.ros_back / rr.ros.max(0.001) - 1.0) * cos_diff.abs()
        };

        let slope_rad = self.env.slope_aspect * PI / 180.0;
        let slope_diff = normal_angle - slope_rad;
        let cos_slope = slope_diff.cos();

        let slope_factor = if cos_slope > 0.0 && self.env.slope > 0.0 {
            1.0 + 2.0 * (self.env.slope * PI / 180.0).tan() * cos_slope
        } else {
            1.0
        };

        (rr.ros * wind_factor * slope_factor).max(0.0)
    }

    fn resample(&self, verts: &[FireVertex]) -> Vec<FireVertex> {
        if verts.len() < 3 { return verts.to_vec(); }

        let n = verts.len();
        let mut lengths = Vec::with_capacity(n);
        let mut total = 0.0;
        for i in 0..n {
            let j = (i + 1) % n;
            let dx = verts[j].x - verts[i].x;
            let dy = verts[j].y - verts[i].y;
            let l = dx.hypot(dy);
            lengths.push(l);
            total += l;
        }

        let target = if n < self.max_vertices {
            (n as f64 * 1.2) as usize
        } else if n > self.max_vertices {
            (self.max_vertices as f64 * 0.8) as usize
        } else {
            n
        };
        let target = target.max(12).min(self.max_vertices);

        let step = total / target as f64;
        let mut result = Vec::with_capacity(target + 4);

        let mut accum = 0.0;
        let mut seg_idx = 0;
        let mut seg_accum = 0.0;

        for _ in 0..target {
            let target_dist = accum + step;
            while seg_idx < n {
                let seg_remaining = lengths[seg_idx] - seg_accum;
                if seg_remaining >= target_dist - accum - seg_accum {
                    let _frac = (target_dist - accum - seg_accum) / seg_remaining.max(1e-6);
                    let i = seg_idx;
                    let j = (seg_idx + 1) % n;
                    let t = (seg_accum + (target_dist - accum - seg_accum)) / lengths[seg_idx].max(1e-6);
                    let t = t.clamp(0.0, 1.0);
                    let x = verts[i].x + (verts[j].x - verts[i].x) * t;
                    let y = verts[i].y + (verts[j].y - verts[i].y) * t;
                    let normal = verts[i].normal_angle + (verts[j].normal_angle - verts[i].normal_angle) * t;
                    result.push(FireVertex {
                        x, y, ros: verts[i].ros, normal_angle: normal,
                    });
                    accum = target_dist;
                    seg_accum += target_dist - accum + step;
                    break;
                } else {
                    accum += seg_remaining;
                    seg_idx += 1;
                    seg_accum = 0.0;
                }
            }
        }

        if result.len() < 6 { return verts.to_vec(); }
        result
    }

    pub fn step(&self, perimeter: &FirePerimeter) -> FirePerimeter {
        let dt = self.time_step_minutes;
        let n = perimeter.vertices.len();
        let mut new_verts = Vec::with_capacity(n);

        for i in 0..n {
            let prev = if i > 0 { i - 1 } else { n - 1 };
            let next = if i < n - 1 { i + 1 } else { 0 };

            let dx = perimeter.vertices[next].x - perimeter.vertices[prev].x;
            let dy = perimeter.vertices[next].y - perimeter.vertices[prev].y;
            let normal = dy.atan2(dx) + PI / 2.0;

            let ros = self.compute_ros_at_angle(normal);
            let dist = ros * dt * 60.0;

            let new_x = perimeter.vertices[i].x + dist * normal.cos();
            let new_y = perimeter.vertices[i].y + dist * normal.sin();

            new_verts.push(FireVertex {
                x: new_x,
                y: new_y,
                ros,
                normal_angle: normal,
            });
        }

        let resampled = self.resample(&new_verts);

        FirePerimeter {
            vertices: resampled,
            elapsed_minutes: perimeter.elapsed_minutes + dt,
        }
    }

    pub fn forecast(&mut self, initial: &FirePerimeter) -> Vec<SpreadResult> {
        let mut results = Vec::new();
        let mut current = initial.clone();
        let mut t = 0.0;
        let mut step_count = 0;

        while t < self.max_forecast_minutes {
            current = self.step(&current);
            t += self.time_step_minutes;
            step_count += 1;

            if step_count % 5 == 0 || t >= self.max_forecast_minutes {
                let warnings = self.check_warnings(&current);
                let max_ros = current.vertices.iter().map(|v| v.ros).fold(0.0_f64, f64::max);
                let avg_ros = if current.vertices.is_empty() {
                    0.0
                } else {
                    current.vertices.iter().map(|v| v.ros).sum::<f64>() / current.vertices.len() as f64
                };
                let area = self.compute_area(&current);

                results.push(SpreadResult {
                    perimeter: current.clone(),
                    warnings,
                    max_ros,
                    avg_ros,
                    area_hectares: area,
                });
            }
        }

        results
    }

    fn compute_area(&self, perimeter: &FirePerimeter) -> f64 {
        let verts = &perimeter.vertices;
        if verts.len() < 3 { return 0.0; }
        let mut area = 0.0;
        let n = verts.len();
        for i in 0..n {
            let j = (i + 1) % n;
            area += verts[i].x * verts[j].y;
            area -= verts[j].x * verts[i].y;
        }
        (area.abs() / 2.0) / 10000.0
    }

    fn check_warnings(&self, perimeter: &FirePerimeter) -> Vec<SpreadWarning> {
        let mut warnings = Vec::new();
        for facility in &self.facilities {
            let mut min_dist = f64::MAX;
            for v in &perimeter.vertices {
                let dx = v.x - facility.x;
                let dy = v.y - facility.y;
                let dist = dx.hypot(dy);
                if dist < min_dist {
                    min_dist = dist;
                }
            }

            if min_dist < facility.warning_radius {
                let avg_ros = if perimeter.vertices.is_empty() {
                    1.0
                } else {
                    perimeter.vertices.iter().map(|v| v.ros).sum::<f64>() / perimeter.vertices.len() as f64
                };
                let eta = if avg_ros > 0.001 { min_dist / (avg_ros * 60.0) } else { f64::MAX };

                let severity = if min_dist < facility.warning_radius * 0.3 {
                    "critical"
                } else if min_dist < facility.warning_radius * 0.6 {
                    "high"
                } else {
                    "moderate"
                };

                warnings.push(SpreadWarning {
                    facility_id: facility.id.clone(),
                    facility_name: facility.name.clone(),
                    facility_type: facility.facility_type.clone(),
                    distance: min_dist,
                    eta_minutes: eta,
                    severity: severity.to_string(),
                });
            }
        }
        warnings.sort_by(|a, b| a.distance.partial_cmp(&b.distance).unwrap_or(std::cmp::Ordering::Equal));
        warnings
    }
}

pub fn extract_fire_front_from_thermal(
    pixels: &[u16],
    width: usize,
    height: usize,
    threshold_temp: f64,
    min_temp: f64,
    max_temp: f64,
    pixel_scale: f64,
) -> Vec<(f64, f64)> {
    let denom = (max_temp - min_temp).max(1.0);
    let threshold_pixel = ((threshold_temp - min_temp) / denom * 16383.0) as u16;

    let mut border_points = Vec::new();
    let step = 4;

    for y in (1..height.saturating_sub(1)).step_by(step) {
        for x in (1..width.saturating_sub(1)).step_by(step) {
            let idx = y * width + x;
            let val = pixels[idx];
            if val < threshold_pixel { continue; }

            let up = pixels[(y - 1) * width + x];
            let down = pixels[(y + 1) * width + x];
            let left = pixels[y * width + (x - 1)];
            let right = pixels[y * width + (x + 1)];

            if up < threshold_pixel || down < threshold_pixel
                || left < threshold_pixel || right < threshold_pixel
            {
                border_points.push((x as f64 * pixel_scale, y as f64 * pixel_scale));
            }
        }
    }

    if border_points.is_empty() {
        return border_points;
    }

    let mut ordered = Vec::new();
    let mut used = vec![false; border_points.len()];
    ordered.push(border_points[0]);
    used[0] = true;

    while ordered.len() < border_points.len() {
        let last = ordered.last().unwrap();
        let mut best_idx = 0;
        let mut best_dist = f64::MAX;

        for (i, p) in border_points.iter().enumerate() {
            if used[i] { continue; }
            let d = (p.0 - last.0).hypot(p.1 - last.1);
            if d < best_dist {
                best_dist = d;
                best_idx = i;
            }
        }

        if best_dist > 50.0 * pixel_scale { break; }
        used[best_idx] = true;
        ordered.push(border_points[best_idx]);
    }

    ordered
}
