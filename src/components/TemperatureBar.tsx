import type { ColormapName, TemperatureReading } from '../types';
import '../styles/TemperatureBar.css';

interface Props {
  minTemp: number;
  maxTemp: number;
  colormap: ColormapName;
  onRangeChange: (min: number, max: number) => void;
  cursorTemp: TemperatureReading | null;
}

const gradients: Record<ColormapName, string> = {
  iron: 'linear-gradient(to right, #000000 0%, #280028 15%, #780050 30%, #c83c00 50%, #ffb400 75%, #ffffdc 100%)',
  hot: 'linear-gradient(to right, #000000 0%, #b40000 30%, #ff7800 55%, #ffff00 80%, #ffffff 100%)',
  inferno: 'linear-gradient(to right, #000004 0%, #1f0c48 15%, #550f6d 30%, #88226a 45%, #ba3655 60%, #e35933 80%, #fcffa4 100%)',
  jet: 'linear-gradient(to right, #000080 0%, #0000ff 12.5%, #0080ff 25%, #00ffff 37.5%, #00ff80 50%, #00ff00 62.5%, #80ff00 75%, #ffff00 87.5%, #ff0000 100%)',
  gray: 'linear-gradient(to right, #000000 0%, #ffffff 100%)',
};

export default function TemperatureBar(props: Props) {
  const { minTemp, maxTemp, colormap, onRangeChange, cursorTemp } = props;

  return (
    <div className="temperature-bar">
      <div className="temp-bar-row">
        <div className="temp-input-group">
          <span className="temp-input-label">最低 °C</span>
          <input
            type="number"
            className="temp-input"
            value={minTemp}
            onChange={e => onRangeChange(parseFloat(e.target.value) || 0, maxTemp)}
            step={1}
          />
        </div>

        <div className="temp-bar-track">
          <div
            className="temp-bar-gradient"
            style={{ background: gradients[colormap] }}
          />
          {cursorTemp && (
            <div
              className="temp-bar-cursor"
              style={{
                left: `${Math.max(0, Math.min(100, (cursorTemp.temperature - minTemp) / (maxTemp - minTemp) * 100))}%`,
              }}
            >
              <div className="cursor-tooltip">
                {cursorTemp.temperature.toFixed(2)}°C
              </div>
            </div>
          )}
        </div>

        <div className="temp-input-group">
          <span className="temp-input-label">最高 °C</span>
          <input
            type="number"
            className="temp-input"
            value={maxTemp}
            onChange={e => onRangeChange(minTemp, parseFloat(e.target.value) || 600)}
            step={1}
          />
        </div>
      </div>

      <div className="temp-bar-ticks">
        {[0, 0.25, 0.5, 0.75, 1].map(t => (
          <div key={t} className="temp-tick">
            <div className="tick-line" />
            <div className="tick-label">
              {(minTemp + (maxTemp - minTemp) * t).toFixed(0)}°
            </div>
          </div>
        ))}
      </div>

      {cursorTemp && (
        <div className="temp-reading">
          <span className="reading-label">测温读数</span>
          <span className="reading-coord">({cursorTemp.x.toFixed(0)}, {cursorTemp.y.toFixed(0)})</span>
          <span className="reading-temp">{cursorTemp.temperature.toFixed(2)} °C</span>
          <span className="reading-pixel">像素: {cursorTemp.pixelValue}</span>
        </div>
      )}
    </div>
  );
}
