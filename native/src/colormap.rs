pub type ColormapFn = fn(f64) -> (u8, u8, u8);

fn lerp(a: f64, b: f64, t: f64) -> f64 {
    a + (b - a) * t
}

fn lerp_color(ca: (u8, u8, u8), cb: (u8, u8, u8), t: f64) -> (u8, u8, u8) {
    (
        lerp(ca.0 as f64, cb.0 as f64, t).round() as u8,
        lerp(ca.1 as f64, cb.1 as f64, t).round() as u8,
        lerp(ca.2 as f64, cb.2 as f64, t).round() as u8,
    )
}

fn sample_gradient(stops: &[(f64, (u8, u8, u8))], t: f64) -> (u8, u8, u8) {
    if t <= stops[0].0 {
        return stops[0].1;
    }
    if t >= stops[stops.len() - 1].0 {
        return stops[stops.len() - 1].1;
    }
    for i in 0..stops.len() - 1 {
        let (t0, c0) = stops[i];
        let (t1, c1) = stops[i + 1];
        if t >= t0 && t <= t1 {
            let span = (t1 - t0).max(1e-9);
            let tt = (t - t0) / span;
            return lerp_color(c0, c1, tt);
        }
    }
    stops[0].1
}

pub fn iron(t: f64) -> (u8, u8, u8) {
    let stops: [(f64, (u8, u8, u8)); 6] = [
        (0.00, (0, 0, 0)),
        (0.15, (40, 0, 40)),
        (0.30, (120, 0, 80)),
        (0.50, (200, 60, 0)),
        (0.75, (255, 180, 0)),
        (1.00, (255, 255, 220)),
    ];
    sample_gradient(&stops, t)
}

pub fn hot(t: f64) -> (u8, u8, u8) {
    let stops: [(f64, (u8, u8, u8)); 5] = [
        (0.00, (0, 0, 0)),
        (0.30, (180, 0, 0)),
        (0.55, (255, 120, 0)),
        (0.80, (255, 255, 0)),
        (1.00, (255, 255, 255)),
    ];
    sample_gradient(&stops, t)
}

pub fn inferno(t: f64) -> (u8, u8, u8) {
    let stops: [(f64, (u8, u8, u8)); 7] = [
        (0.00, (0, 0, 4)),
        (0.15, (31, 12, 72)),
        (0.30, (85, 15, 109)),
        (0.45, (136, 34, 106)),
        (0.60, (186, 54, 85)),
        (0.80, (227, 89, 51)),
        (1.00, (252, 255, 164)),
    ];
    sample_gradient(&stops, t)
}

pub fn jet(t: f64) -> (u8, u8, u8) {
    let stops: [(f64, (u8, u8, u8)); 9] = [
        (0.00, (0, 0, 128)),
        (0.125, (0, 0, 255)),
        (0.25, (0, 128, 255)),
        (0.375, (0, 255, 255)),
        (0.50, (0, 255, 128)),
        (0.625, (0, 255, 0)),
        (0.75, (128, 255, 0)),
        (0.875, (255, 255, 0)),
        (1.00, (255, 0, 0)),
    ];
    sample_gradient(&stops, t)
}

pub fn gray(t: f64) -> (u8, u8, u8) {
    let v = (t.clamp(0.0, 1.0) * 255.0).round() as u8;
    (v, v, v)
}

pub fn get_colormap(name: &str) -> ColormapFn {
    match name {
        "hot" => hot,
        "inferno" => inferno,
        "jet" => jet,
        "gray" => gray,
        _ => iron,
    }
}

pub fn pixel_to_temperature_calibrated(
    pixel: u16,
    bit_depth: usize,
    t_min: f64,
    t_max: f64,
    gain: f32,
    offset: f32,
) -> f64 {
    let max_val = (1u32 << bit_depth) - 1;
    let normalized = pixel as f64 / max_val as f64;
    let base = t_min + normalized * (t_max - t_min);
    base * gain as f64 + offset as f64
}
