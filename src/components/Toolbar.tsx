import type { ColormapName, SessionStats } from '../types';
import type { ToolMode } from '../App';
import '../styles/Toolbar.css';

interface Props {
  isPlaying: boolean;
  setIsPlaying: (v: boolean) => void;
  toolMode: ToolMode;
  setToolMode: (v: ToolMode) => void;
  onOpenFile: () => void;
  onStepFrame: () => void;
  onReset: () => void;
  onExport: () => void;
  colormap: ColormapName;
  setColormap: (v: ColormapName) => void;
  isLoading: boolean;
  stats: SessionStats;
  drawingPolygon: boolean;
  setDrawingPolygon: (v: boolean) => void;
}

const colormapOptions: { value: ColormapName; label: string }[] = [
  { value: 'iron', label: '铁色' },
  { value: 'hot', label: '热色' },
  { value: 'inferno', label: '地狱' },
  { value: 'jet', label: '彩虹' },
  { value: 'gray', label: '灰度' },
];

export default function Toolbar(props: Props) {
  const {
    isPlaying, setIsPlaying, toolMode, setToolMode,
    onOpenFile, onStepFrame, onReset, onExport,
    colormap, setColormap, isLoading, stats,
    drawingPolygon, setDrawingPolygon,
  } = props;

  const progress = stats.totalFrames > 0
    ? (stats.processedFrames / stats.totalFrames * 100).toFixed(1)
    : '0.0';

  return (
    <div className="toolbar">
      <div className="toolbar-group">
        <button className="tb-btn primary" onClick={onOpenFile} disabled={isLoading}>
          <span className="tb-icon">📂</span>
          <span>打开 SEQ</span>
        </button>
        <div className="tb-divider" />
        <button
          className={`tb-btn ${isPlaying ? 'active danger' : 'success'}`}
          onClick={() => setIsPlaying(!isPlaying)}
          disabled={isLoading}
        >
          <span className="tb-icon">{isPlaying ? '⏸' : '▶'}</span>
          <span>{isPlaying ? '暂停' : '播放'}</span>
        </button>
        <button className="tb-btn" onClick={onStepFrame} disabled={isLoading || isPlaying}>
          <span className="tb-icon">⏭</span>
          <span>单帧</span>
        </button>
        <button className="tb-btn" onClick={onReset} disabled={isLoading}>
          <span className="tb-icon">🔄</span>
          <span>重置</span>
        </button>
        <button className="tb-btn" onClick={onExport} disabled={stats.processedFrames === 0}>
          <span className="tb-icon">💾</span>
          <span>导出</span>
        </button>
      </div>

      <div className="toolbar-group">
        <div className="tb-progress">
          <div className="tb-progress-bar">
            <div
              className="tb-progress-fill"
              style={{ width: `${progress}%` }}
            />
          </div>
          <span className="tb-progress-text">
            {stats.processedFrames} / {stats.totalFrames || '?'} ({progress}%)
          </span>
        </div>
      </div>

      <div className="toolbar-group">
        <div className="tb-label">色带</div>
        <select
          className="tb-select"
          value={colormap}
          onChange={e => setColormap(e.target.value as ColormapName)}
        >
          {colormapOptions.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      <div className="toolbar-group">
        <div className="tb-label">工具</div>
        <div className="tb-toggle-group">
          <button
            className={`tb-toggle ${toolMode === 'pan' ? 'active' : ''}`}
            onClick={() => { setToolMode('pan'); setDrawingPolygon(false); }}
            title="平移/缩放"
          >🖐</button>
          <button
            className={`tb-toggle ${toolMode === 'measure' ? 'active' : ''}`}
            onClick={() => { setToolMode('measure'); setDrawingPolygon(false); }}
            title="测温"
          >🌡</button>
          <button
            className={`tb-toggle ${toolMode === 'polygon' ? 'active' : ''} ${drawingPolygon ? 'drawing' : ''}`}
            onClick={() => {
              if (toolMode === 'polygon' && drawingPolygon) {
                setDrawingPolygon(false);
              } else {
                setToolMode('polygon');
                setDrawingPolygon(true);
              }
            }}
            title="火线标定"
          >{drawingPolygon ? '✓' : '🔺'}</button>
        </div>
      </div>

      <div className="toolbar-group stats-group">
        <div className="tb-stat">
          <span className="tb-stat-label">FPS</span>
          <span className="tb-stat-value">{stats.fps.toFixed(1)}</span>
        </div>
        <div className="tb-stat">
          <span className="tb-stat-label">特征点</span>
          <span className="tb-stat-value">{stats.featureMatches}</span>
        </div>
        <div className="tb-stat">
          <span className="tb-stat-label">内点率</span>
          <span className="tb-stat-value">{(stats.inlierRatio * 100).toFixed(0)}%</span>
        </div>
      </div>
    </div>
  );
}
