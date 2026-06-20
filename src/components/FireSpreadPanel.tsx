import { useState, useCallback, useEffect } from 'react';
import { getStitcherAPI } from '../utils/api';
import type {
  FuelModelEntry,
  FireSpreadResult,
  SpreadWarning,
  FireSpreadParams,
  CriticalFacilityInput,
} from '../types';
import '../styles/FireSpreadPanel.css';

interface Props {
  sessionId: number | null;
  fireFrontPoints: Array<{ x: number; y: number }>;
  onSpreadResult: (result: FireSpreadResult | null) => void;
  onWarnings: (warnings: SpreadWarning[]) => void;
}

export default function FireSpreadPanel({ sessionId, fireFrontPoints, onSpreadResult, onWarnings }: Props) {
  const [fuelModels, setFuelModels] = useState<FuelModelEntry[]>([]);
  const [selectedFuel, setSelectedFuel] = useState(4);
  const [windSpeed, setWindSpeed] = useState(5.0);
  const [windDirection, setWindDirection] = useState(45);
  const [slope, setSlope] = useState(10);
  const [slopeAspect, setSlopeAspect] = useState(0);
  const [m1, setM1] = useState(0.05);
  const [m10, setM10] = useState(0.07);
  const [m100, setM100] = useState(0.10);
  const [mlh, setMlh] = useState(0.50);
  const [mlw, setMlw] = useState(0.60);
  const [forecastMinutes, setForecastMinutes] = useState(60);
  const [timeStep, setTimeStep] = useState(1.0);
  const [computing, setComputing] = useState(false);
  const [result, setResult] = useState<FireSpreadResult | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [facilities, setFacilities] = useState<CriticalFacilityInput[]>([
    { id: 'tower1', name: '高压铁塔 A', x: 800, y: 400, type: '高压铁塔', warningRadius: 200 },
    { id: 'tower2', name: '高压铁塔 B', x: 500, y: 700, type: '高压铁塔', warningRadius: 200 },
    { id: 'village1', name: '李家湾居民点', x: 900, y: 600, type: '居民点', warningRadius: 300 },
  ]);

  useEffect(() => {
    const api = getStitcherAPI();
    const models = api.getFuelModels();
    if (models && models.length > 0) {
      setFuelModels(models);
    }
  }, []);

  const runSpread = useCallback(() => {
    if (sessionId === null) return;
    setComputing(true);
    try {
      const api = getStitcherAPI();
      const params: FireSpreadParams = {
        fuelModelId: selectedFuel,
        windSpeed,
        windDirection,
        slope,
        slopeAspect,
        m1, m10, m100, mlh, mlw,
        forecastMinutes,
        timeStep,
        fireFrontPoints,
        facilities,
      };
      const res = api.runFireSpread(params);
      setResult(res);
      onSpreadResult(res);
      onWarnings(res.warnings || []);
    } catch (e) {
      console.error('Fire spread computation failed:', e);
      setResult(null);
      onSpreadResult(null);
      onWarnings([]);
    } finally {
      setComputing(false);
    }
  }, [sessionId, selectedFuel, windSpeed, windDirection, slope, slopeAspect, m1, m10, m100, mlh, mlw, forecastMinutes, timeStep, fireFrontPoints, facilities, onSpreadResult, onWarnings]);

  const selectedModel = fuelModels.find(m => m.id === selectedFuel);

  return (
    <div className={`fire-spread-panel ${expanded ? 'expanded' : ''}`}>
      <div className="fsp-header" onClick={() => setExpanded(!expanded)}>
        <span className="fsp-icon">🔥</span>
        <span className="fsp-title">林火蔓延推演</span>
        <span className={`fsp-expand ${expanded ? 'open' : ''}`}>▾</span>
      </div>

      {expanded && (
        <div className="fsp-body">
          <div className="fsp-section">
            <div className="fsp-section-title">可燃物模型</div>
            <select value={selectedFuel} onChange={e => setSelectedFuel(Number(e.target.value))} className="fsp-select">
              {fuelModels.map(m => (
                <option key={m.id} value={m.id}>{m.id}. {m.name}</option>
              ))}
            </select>
            {selectedModel && <div className="fsp-hint">层深 {selectedModel.depth}m</div>}
          </div>

          <div className="fsp-section">
            <div className="fsp-section-title">风场参数</div>
            <div className="fsp-row">
              <label>风速</label>
              <input type="number" value={windSpeed} onChange={e => setWindSpeed(Number(e.target.value))} step={0.5} min={0} className="fsp-input" />
              <span className="fsp-unit">m/s</span>
            </div>
            <div className="fsp-row">
              <label>风向</label>
              <input type="number" value={windDirection} onChange={e => setWindDirection(Number(e.target.value))} step={5} min={0} max={360} className="fsp-input" />
              <span className="fsp-unit">°</span>
            </div>
          </div>

          <div className="fsp-section">
            <div className="fsp-section-title">地形参数</div>
            <div className="fsp-row">
              <label>坡度</label>
              <input type="number" value={slope} onChange={e => setSlope(Number(e.target.value))} step={1} min={0} max={90} className="fsp-input" />
              <span className="fsp-unit">°</span>
            </div>
            <div className="fsp-row">
              <label>坡向</label>
              <input type="number" value={slopeAspect} onChange={e => setSlopeAspect(Number(e.target.value))} step={5} min={0} max={360} className="fsp-input" />
              <span className="fsp-unit">°</span>
            </div>
          </div>

          <div className="fsp-section">
            <div className="fsp-section-title">含水率</div>
            <div className="fsp-grid-2">
              <div className="fsp-row">
                <label>1h</label>
                <input type="number" value={m1} onChange={e => setM1(Number(e.target.value))} step={0.01} min={0} max={1} className="fsp-input-sm" />
              </div>
              <div className="fsp-row">
                <label>10h</label>
                <input type="number" value={m10} onChange={e => setM10(Number(e.target.value))} step={0.01} min={0} max={1} className="fsp-input-sm" />
              </div>
              <div className="fsp-row">
                <label>100h</label>
                <input type="number" value={m100} onChange={e => setM100(Number(e.target.value))} step={0.01} min={0} max={1} className="fsp-input-sm" />
              </div>
              <div className="fsp-row">
                <label>活草</label>
                <input type="number" value={mlh} onChange={e => setMlh(Number(e.target.value))} step={0.01} min={0} max={1} className="fsp-input-sm" />
              </div>
              <div className="fsp-row">
                <label>活木</label>
                <input type="number" value={mlw} onChange={e => setMlw(Number(e.target.value))} step={0.01} min={0} max={1} className="fsp-input-sm" />
              </div>
            </div>
          </div>

          <div className="fsp-section">
            <div className="fsp-section-title">推演设置</div>
            <div className="fsp-row">
              <label>预报</label>
              <input type="number" value={forecastMinutes} onChange={e => setForecastMinutes(Number(e.target.value))} step={5} min={5} max={240} className="fsp-input" />
              <span className="fsp-unit">分钟</span>
            </div>
            <div className="fsp-row">
              <label>步长</label>
              <input type="number" value={timeStep} onChange={e => setTimeStep(Number(e.target.value))} step={0.5} min={0.5} max={10} className="fsp-input" />
              <span className="fsp-unit">分钟</span>
            </div>
          </div>

          <div className="fsp-section">
            <div className="fsp-section-title">火线前锋点</div>
            <div className="fsp-hint">{fireFrontPoints.length} 个点已从热力图提取</div>
          </div>

          <button
            className="fsp-run-btn"
            onClick={runSpread}
            disabled={computing || fireFrontPoints.length === 0}
          >
            {computing ? '⏳ 推演中...' : '▶ 启动推演'}
          </button>

          {result && (
            <div className="fsp-results">
              <div className="fsp-result-title">罗瑟梅尔方程输出</div>
              <div className="fsp-result-grid">
                <div className="fsp-metric">
                  <span className="fsp-metric-label">ROS (头火)</span>
                  <span className="fsp-metric-value">{result.rothermel.ros.toFixed(2)}</span>
                  <span className="fsp-metric-unit">m/min</span>
                </div>
                <div className="fsp-metric">
                  <span className="fsp-metric-label">ROS (尾火)</span>
                  <span className="fsp-metric-value">{result.rothermel.rosBack.toFixed(2)}</span>
                  <span className="fsp-metric-unit">m/min</span>
                </div>
                <div className="fsp-metric">
                  <span className="fsp-metric-label">火焰长度</span>
                  <span className="fsp-metric-value">{result.rothermel.flameLength.toFixed(1)}</span>
                  <span className="fsp-metric-unit">m</span>
                </div>
                <div className="fsp-metric">
                  <span className="fsp-metric-label">火线强度</span>
                  <span className="fsp-metric-value">{result.rothermel.firelineIntensity.toFixed(0)}</span>
                  <span className="fsp-metric-unit">kW/m</span>
                </div>
              </div>

              <div className="fsp-result-title" style={{ marginTop: 8 }}>
                推演快照 ({result.snapshots.length} 个)
              </div>
              {result.snapshots.length > 0 && (
                <div className="fsp-snapshot-summary">
                  <div>最终面积: <strong>{result.snapshots[result.snapshots.length - 1].areaHectares.toFixed(1)} 公顷</strong></div>
                  <div>最大蔓延速率: <strong>{result.snapshots[result.snapshots.length - 1].maxRos.toFixed(2)} m/min</strong></div>
                </div>
              )}

              {result.warnings.length > 0 && (
                <div className="fsp-warnings">
                  <div className="fsp-result-title" style={{ color: '#ff4d4f' }}>⚠️ 临界设施预警</div>
                  {result.warnings.map((w, i) => (
                    <div key={i} className={`fsp-warning severity-${w.severity}`}>
                      <span className="fsp-warn-severity">
                        {w.severity === 'critical' ? '🔴' : w.severity === 'high' ? '🟠' : '🟡'}
                      </span>
                      <span className="fsp-warn-name">{w.facilityName}</span>
                      <span className="fsp-warn-type">({w.facilityType})</span>
                      <span className="fsp-warn-dist">距火线 {w.distance.toFixed(0)}m</span>
                      <span className="fsp-warn-eta">预计 {w.etaMinutes.toFixed(0)} 分钟到达</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
