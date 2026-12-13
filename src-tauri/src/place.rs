//! 창을 화면 가장자리에 붙이는 좌표 계산.

#[derive(Clone, Copy, Debug, PartialEq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Edge {
    Top,
    Bottom,
    Left,
    Right,
}

/// 작업 표시줄을 뺀 화면 영역(물리 픽셀)
#[derive(Clone, Copy, Debug)]
pub struct Area {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

/// 가장 가까운 가장자리와, 그 가장자리 위의 위치(0.0~1.0)
pub fn nearest(area: Area, px: f64, py: f64) -> (Edge, f64) {
    let (x, y) = (area.x as f64, area.y as f64);
    let (w, h) = (area.width.max(1) as f64, area.height.max(1) as f64);
    let distances = [
        (Edge::Top, py - y),
        (Edge::Bottom, y + h - py),
        (Edge::Left, px - x),
        (Edge::Right, x + w - px),
    ];
    let edge = distances
        .iter()
        .min_by(|a, b| a.1.total_cmp(&b.1))
        .map(|d| d.0)
        .unwrap_or(Edge::Top);
    let along = match edge {
        Edge::Top | Edge::Bottom => (px - x) / w,
        Edge::Left | Edge::Right => (py - y) / h,
    };
    (edge, along.clamp(0.0, 1.0))
}

/// 창의 왼쪽 위 좌표. 창 중심이 `along`에 오되 화면 밖으로 나가지 않는다.
pub fn origin(area: Area, edge: Edge, along: f64, width: i32, height: i32) -> (i32, i32) {
    let slide = |start: i32, length: i32, size: i32| {
        let center = start as f64 + along * length as f64;
        let max = (start + length - size).max(start);
        ((center - size as f64 / 2.0).round() as i32).clamp(start, max)
    };
    match edge {
        Edge::Top => (slide(area.x, area.width, width), area.y),
        Edge::Bottom => (slide(area.x, area.width, width), area.y + area.height - height),
        Edge::Left => (area.x, slide(area.y, area.height, height)),
        Edge::Right => (area.x + area.width - width, slide(area.y, area.height, height)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const AREA: Area = Area { x: 0, y: 0, width: 1920, height: 1040 };

    #[test]
    fn starts_at_top_center() {
        assert_eq!(origin(AREA, Edge::Top, 0.5, 160, 40), (880, 0));
    }

    #[test]
    fn always_sticks_to_an_edge() {
        assert_eq!(nearest(AREA, 960.0, 300.0).0, Edge::Top);
        assert_eq!(nearest(AREA, 960.0, 900.0).0, Edge::Bottom);
        assert_eq!(nearest(AREA, 100.0, 500.0).0, Edge::Left);
        assert_eq!(nearest(AREA, 1900.0, 500.0).0, Edge::Right);
    }

    #[test]
    fn stays_inside_the_screen() {
        assert_eq!(origin(AREA, Edge::Top, 0.0, 336, 40), (0, 0));
        assert_eq!(origin(AREA, Edge::Right, 1.0, 160, 56), (1760, 984));
        assert_eq!(origin(AREA, Edge::Bottom, 1.0, 160, 40), (1760, 1000));
    }

    #[test]
    fn works_on_a_second_monitor_left_of_the_first() {
        let left = Area { x: -1280, y: 0, width: 1280, height: 984 };
        assert_eq!(origin(left, Edge::Top, 0.5, 160, 40), (-720, 0));
    }
}
