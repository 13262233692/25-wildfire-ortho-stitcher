import type { FrameMetadata, SessionStats, FirePolygon } from '../types';
import type { ToolMode } from '../App';
import '../styles/SidePanel.css';

interface Props {
  stats: SessionStats;
  metadata: FrameMetadata | null;
  polygons: FirePolygon[];
  onDeletePolygon: (id: string) => void;
  toolMode: ToolMode;
}

export default function SidePanel(props: Props) {
  const { stats, metadata, polygons, onDeletePolygon, toolMode } = props;

  return (
    <aside className="side-panel">
      <section className="panel-section">
        <h3 className="panel-title">
          <span className="panel-icon">📊</span>
          <span>拼接状态</span>
        </h3>
        <div className="stat-grid">
          <StatItem label="总帧数" value={stats.totalFrames.toString()} />
          <StatItem label="已处理" value={stats.processedFrames.toString()} highlight />
          <StatItem label="拼接宽度" value={`${stats.mosaicWidth} px`} />
          <StatItem label="拼接高度" value={`${stats.mosaicHeight} px`} />
          <StatItem label="处理速率" value={`${stats.fps.toFixed(1)} fps`} />
          <StatItem
            label="内存占用"
            value={stats.mosaicWidth > 0
              ? `${(stats.mosaicWidth * stats.mosaicHeight * 4 / 1024 / 1024).toFixed(1)} MB`
              : '-'}
          />
        </div>
      </section>

      <section className="panel-section">
        <h3 className="panel-title">
          <span className="panel-icon">🛰️</span>
          <span>当前帧遥测</span>
        </h3>
        {metadata ? (
          <>
            <div className="meta-row">
              <span className="meta-label">帧序号</span>
              <span className="meta-value">#{metadata.frameIndex}</span>
            </div>
            <div className="meta-row">
              <span className="meta-label">时间戳</span>
              <span className="meta-value">{new Date(metadata.timestamp * 1000).toLocaleTimeString()}</span>
            </div>
            <div className="meta-row">
              <span className="meta-label">分辨率</span>
              <span className="meta-value">{metadata.width} × {metadata.height}</span>
            </div>
            <div className="meta-row">
              <span className="meta-label">位深</span>
              <span className="meta-value">{metadata.bitDepth}-bit</span>
            </div>
            <div className="meta-subtitle">GPS 坐标</div>
            <div className="meta-row">
              <span className="meta-label">纬度</span>
              <span className="meta-value mono">{metadata.gps.latitude.toFixed(6)}°</span>
            </div>
            <div className="meta-row">
              <span className="meta-label">经度</span>
              <span className="meta-value mono">{metadata.gps.longitude.toFixed(6)}°</span>
            </div>
            <div className="meta-row">
              <span className="meta-label">海拔</span>
              <span className="meta-value mono">{metadata.gps.altitude.toFixed(1)} m</span>
            </div>
            <div className="meta-subtitle">飞行姿态</div>
            <div className="meta-row">
              <span className="meta-label">横滚 Roll</span>
              <span className="meta-value mono">{metadata.attitude.roll.toFixed(2)}°</span>
            </div>
            <div className="meta-row">
              <span className="meta-label">俯仰 Pitch</span>
              <span className="meta-value mono">{metadata.attitude.pitch.toFixed(2)}°</span>
            </div>
            <div className="meta-row">
              <span className="meta-label">偏航 Yaw</span>
              <span className="meta-value mono">{metadata.attitude.yaw.toFixed(2)}°</span>
            </div>
            <div className="meta-subtitle">测温范围</div>
            <div className="temp-range-bar">
              <div className="temp-range-label low">{metadata.temperatureRange.min.toFixed(1)}°C</div>
              <div className="temp-range-gradient" />
              <div className="temp-range-label high">{metadata.temperatureRange.max.toFixed(1)}°C</div>
            </div>
          </>
        ) : (
          <div className="panel-empty">等待加载视频帧…</div>
        )}
      </section>

      <section className="panel-section flex-grow">
        <h3 className="panel-title">
          <span className="panel-icon">🔥</span>
          <span>火线标定点</span>
          <span className="badge">{polygons.length}</span>
        </h3>
        {toolMode === 'polygon' && (
          <div className="panel-hint">
            💡 在画布上点击添加多边形顶点，双击完成闭合
          </div>
        )}
        {polygons.length === 0 ? (
          <div className="panel-empty">
            尚未标定火线区域<br />
            <span className="hint">切换到 🔺 工具开始标定</span>
          </div>
        ) : (
          <ul className="polygon-list">
            {polygons.map(p => (
              <li key={p.id} className="polygon-item">
                <div className="polygon-header">
                  <span className="polygon-color" style={{ background: p.color }} />
                  <span className="polygon-name">{p.label}</span>
                  <button
                    className="polygon-delete"
                    onClick={() => onDeletePolygon(p.id)}
                    title="删除"
                  >×</button>
                </div>
                <div className="polygon-stats">
                  <div>
                    <span className="meta-label">顶点数</span>
                    <span className="meta-value">{p.points.length}</span>
                  </div>
                  <div>
                    <span className="meta-label">平均温度</span>
                    <span className="meta-value temp">{p.avgTemperature.toFixed(1)}°C</span>
                  </div>
                  <div>
                    <span className="meta-label">最高温度</span>
                    <span className="meta-value temp hot">{p.maxTemperature.toFixed(1)}°C</span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </aside>
  );
}

function StatItem({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="stat-item">
      <span className="stat-label">{label}</span>
      <span className={`stat-value ${highlight ? 'highlight' : ''}`}>{value}</span>
    </div>
  );
}
