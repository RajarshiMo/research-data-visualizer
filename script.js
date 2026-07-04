const sampleCsv = `Time,Temperature,pH,Growth,Condition
0,21.3,7.1,0.08,Control
1,21.6,7.0,0.12,Control
2,22.1,6.9,0.17,Control
3,22.4,6.8,0.23,Control
4,22.9,6.7,0.31,Control
5,23.1,6.7,0.41,Control
0,21.2,7.1,0.09,Treatment
1,22.0,7.0,0.15,Treatment
2,22.8,6.8,0.24,Treatment
3,23.6,6.7,0.36,Treatment
4,24.4,6.6,0.52,Treatment
5,25.1,6.5,0.71,Treatment`;

const state = {
  rows: [],
  columns: [],
};

const els = {
  csvInput: document.querySelector("#csvInput"),
  fileInput: document.querySelector("#fileInput"),
  loadButton: document.querySelector("#loadButton"),
  clearButton: document.querySelector("#clearButton"),
  sampleButton: document.querySelector("#sampleButton"),
  chartType: document.querySelector("#chartType"),
  xColumn: document.querySelector("#xColumn"),
  yColumn: document.querySelector("#yColumn"),
  groupColumn: document.querySelector("#groupColumn"),
  showTrend: document.querySelector("#showTrend"),
  exportButton: document.querySelector("#exportButton"),
  loadStatus: document.querySelector("#loadStatus"),
  rowCount: document.querySelector("#rowCount"),
  columnCount: document.querySelector("#columnCount"),
  missingCount: document.querySelector("#missingCount"),
  chartTitle: document.querySelector("#chartTitle"),
  chart: document.querySelector("#chart"),
  dataTable: document.querySelector("#dataTable"),
  statsList: document.querySelector("#statsList"),
};

function parseCsv(text) {
  const lines = text
    .trim()
    .split(/\r?\n/)
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error("Add at least one header row and one data row.");
  }

  const parsed = lines.map((line) => {
    const cells = [];
    let value = "";
    let inQuotes = false;

    for (let i = 0; i < line.length; i += 1) {
      const char = line[i];
      const next = line[i + 1];
      if (char === '"' && next === '"') {
        value += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === "," && !inQuotes) {
        cells.push(value.trim());
        value = "";
      } else {
        value += char;
      }
    }
    cells.push(value.trim());
    return cells;
  });

  const columns = parsed[0].map((column, index) => column || `Column ${index + 1}`);
  const rows = parsed.slice(1).map((cells) => {
    const row = {};
    columns.forEach((column, index) => {
      const raw = cells[index] ?? "";
      const numeric = Number(raw);
      row[column] = raw !== "" && Number.isFinite(numeric) ? numeric : raw;
    });
    return row;
  });

  return { columns, rows };
}

function setOptions(select, options, includeNone = false) {
  select.innerHTML = "";
  if (includeNone) {
    select.add(new Option("None", ""));
  }
  options.forEach((option) => select.add(new Option(option, option)));
}

function numericColumns(rows, columns) {
  return columns.filter((column) => rows.some((row) => typeof row[column] === "number"));
}

function loadData(text) {
  const parsed = parseCsv(text);
  state.rows = parsed.rows;
  state.columns = parsed.columns;

  const numbers = numericColumns(state.rows, state.columns);
  setOptions(els.xColumn, state.columns);
  setOptions(els.yColumn, numbers.length ? numbers : state.columns);
  setOptions(els.groupColumn, state.columns, true);

  els.xColumn.value = state.columns[0] || "";
  els.yColumn.value = numbers.find((column) => column !== els.xColumn.value) || numbers[0] || state.columns[1] || state.columns[0] || "";
  els.groupColumn.value = state.columns.find((column) => typeof state.rows[0]?.[column] === "string") || "";

  els.loadStatus.textContent = `Loaded ${state.rows.length} rows.`;
  renderAll();
}

function format(value) {
  if (typeof value === "number") {
    return Number.isInteger(value) ? value.toString() : value.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
  }
  return value || "-";
}

function updateMetrics() {
  const missing = state.rows.reduce(
    (total, row) => total + state.columns.filter((column) => row[column] === "").length,
    0,
  );
  els.rowCount.textContent = state.rows.length;
  els.columnCount.textContent = state.columns.length;
  els.missingCount.textContent = missing;
}

function renderTable() {
  const rows = state.rows.slice(0, 8);
  els.dataTable.innerHTML = "";
  if (!rows.length) return;

  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  state.columns.forEach((column) => {
    const th = document.createElement("th");
    th.textContent = column;
    headRow.append(th);
  });
  thead.append(headRow);

  const tbody = document.createElement("tbody");
  rows.forEach((row) => {
    const tr = document.createElement("tr");
    state.columns.forEach((column) => {
      const td = document.createElement("td");
      td.textContent = format(row[column]);
      tr.append(td);
    });
    tbody.append(tr);
  });

  els.dataTable.append(thead, tbody);
}

function renderStats() {
  els.statsList.innerHTML = "";
  const y = els.yColumn.value;
  const values = state.rows.map((row) => row[y]).filter((value) => typeof value === "number");

  const statPairs = values.length
    ? [
        ["Mean", values.reduce((sum, value) => sum + value, 0) / values.length],
        ["Minimum", Math.min(...values)],
        ["Maximum", Math.max(...values)],
        ["Range", Math.max(...values) - Math.min(...values)],
        ["Numeric n", values.length],
      ]
    : [
        ["Selected Y", y || "-"],
        ["Numeric n", 0],
      ];

  statPairs.forEach(([label, value]) => {
    const wrapper = document.createElement("div");
    const dt = document.createElement("dt");
    const dd = document.createElement("dd");
    dt.textContent = label;
    dd.textContent = format(value);
    wrapper.append(dt, dd);
    els.statsList.append(wrapper);
  });
}

function extent(values) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min === max) return [min - 1, max + 1];
  const pad = (max - min) * 0.08;
  return [min - pad, max + pad];
}

function scale(value, domain, range) {
  return range[0] + ((value - domain[0]) / (domain[1] - domain[0])) * (range[1] - range[0]);
}

function svgEl(name, attrs = {}) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
  return node;
}

function groupRows(rows, groupColumn) {
  if (!groupColumn) return [["Data", rows]];
  const groups = new Map();
  rows.forEach((row) => {
    const key = String(row[groupColumn] || "Unlabeled");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  });
  return [...groups.entries()];
}

function trendLine(points) {
  const n = points.length;
  if (n < 2) return null;
  const sumX = points.reduce((sum, point) => sum + point.xValue, 0);
  const sumY = points.reduce((sum, point) => sum + point.yValue, 0);
  const sumXY = points.reduce((sum, point) => sum + point.xValue * point.yValue, 0);
  const sumXX = points.reduce((sum, point) => sum + point.xValue * point.xValue, 0);
  const denominator = n * sumXX - sumX * sumX;
  if (denominator === 0) return null;
  const slope = (n * sumXY - sumX * sumY) / denominator;
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
}

function renderChart() {
  const width = Math.max(760, els.chart.clientWidth || 900);
  const height = els.chart.clientHeight || 480;
  const margin = { top: 34, right: 42, bottom: 58, left: 72 };
  const plot = {
    left: margin.left,
    right: width - margin.right,
    top: margin.top,
    bottom: height - margin.bottom,
  };

  els.chart.setAttribute("viewBox", `0 0 ${width} ${height}`);
  els.chart.innerHTML = "";

  const x = els.xColumn.value;
  const y = els.yColumn.value;
  const group = els.groupColumn.value;
  const type = els.chartType.value;
  const rows = state.rows.filter((row) => typeof row[y] === "number" && row[x] !== "");

  els.chartTitle.textContent = rows.length ? `${y} by ${x}` : "No numeric data for selected axes";
  if (!rows.length) return;

  const xIsNumeric = rows.every((row) => typeof row[x] === "number");
  const categories = xIsNumeric ? [] : [...new Set(rows.map((row) => String(row[x])))];
  const xValues = xIsNumeric ? rows.map((row) => row[x]) : rows.map((row) => categories.indexOf(String(row[x])));
  const yValues = rows.map((row) => row[y]);
  const xDomain = xIsNumeric ? extent(xValues) : [-0.5, Math.max(0.5, categories.length - 0.5)];
  const yDomain = extent(yValues);
  const palette = ["#256b63", "#c47a2c", "#426ca6", "#b9504a", "#686f3e", "#6a5b9b"];

  const background = svgEl("rect", {
    x: 0,
    y: 0,
    width,
    height,
    fill: "#fff",
  });
  els.chart.append(background);

  for (let i = 0; i <= 5; i += 1) {
    const yPos = scale(i, [0, 5], [plot.bottom, plot.top]);
    els.chart.append(svgEl("line", { x1: plot.left, x2: plot.right, y1: yPos, y2: yPos, stroke: "#e4e8e6" }));
    const labelValue = yDomain[0] + ((yDomain[1] - yDomain[0]) * i) / 5;
    const label = svgEl("text", { x: plot.left - 12, y: yPos + 4, "text-anchor": "end", fill: "#65717a", "font-size": 12 });
    label.textContent = format(labelValue);
    els.chart.append(label);
  }

  for (let i = 0; i <= 5; i += 1) {
    const value = xDomain[0] + ((xDomain[1] - xDomain[0]) * i) / 5;
    const xPos = scale(value, xDomain, [plot.left, plot.right]);
    els.chart.append(svgEl("line", { x1: xPos, x2: xPos, y1: plot.top, y2: plot.bottom, stroke: "#f0f2ef" }));
    const label = svgEl("text", { x: xPos, y: plot.bottom + 24, "text-anchor": "middle", fill: "#65717a", "font-size": 12 });
    label.textContent = xIsNumeric ? format(value) : categories[Math.round(value)] || "";
    els.chart.append(label);
  }

  els.chart.append(svgEl("line", { x1: plot.left, x2: plot.left, y1: plot.top, y2: plot.bottom, stroke: "#9ba8ad" }));
  els.chart.append(svgEl("line", { x1: plot.left, x2: plot.right, y1: plot.bottom, y2: plot.bottom, stroke: "#9ba8ad" }));

  const grouped = groupRows(rows, group);
  grouped.forEach(([name, groupData], groupIndex) => {
    const color = palette[groupIndex % palette.length];
    const points = groupData
      .map((row) => {
        const xValue = xIsNumeric ? row[x] : categories.indexOf(String(row[x]));
        return {
          xValue,
          yValue: row[y],
          cx: scale(xValue, xDomain, [plot.left, plot.right]),
          cy: scale(row[y], yDomain, [plot.bottom, plot.top]),
        };
      })
      .sort((a, b) => a.xValue - b.xValue);

    if (type === "bar") {
      const barWidth = Math.max(8, (plot.right - plot.left) / Math.max(points.length * grouped.length, 8) - 4);
      points.forEach((point) => {
        const xOffset = (groupIndex - (grouped.length - 1) / 2) * (barWidth + 3);
        els.chart.append(
          svgEl("rect", {
            x: point.cx - barWidth / 2 + xOffset,
            y: point.cy,
            width: barWidth,
            height: Math.max(1, plot.bottom - point.cy),
            rx: 3,
            fill: color,
            opacity: 0.86,
          }),
        );
      });
    } else {
      if (type === "line") {
        const path = points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.cx} ${point.cy}`).join(" ");
        els.chart.append(svgEl("path", { d: path, fill: "none", stroke: color, "stroke-width": 3, "stroke-linejoin": "round" }));
      }
      points.forEach((point) => {
        els.chart.append(svgEl("circle", { cx: point.cx, cy: point.cy, r: 4.5, fill: color, stroke: "#fff", "stroke-width": 1.5 }));
      });
    }

    if (els.showTrend.checked && xIsNumeric && type !== "bar") {
      const fit = trendLine(points);
      if (fit) {
        const x1 = xDomain[0];
        const x2 = xDomain[1];
        const trend = svgEl("line", {
          x1: scale(x1, xDomain, [plot.left, plot.right]),
          y1: scale(fit.slope * x1 + fit.intercept, yDomain, [plot.bottom, plot.top]),
          x2: scale(x2, xDomain, [plot.left, plot.right]),
          y2: scale(fit.slope * x2 + fit.intercept, yDomain, [plot.bottom, plot.top]),
          stroke: color,
          "stroke-width": 2,
          "stroke-dasharray": "7 5",
          opacity: 0.7,
        });
        els.chart.append(trend);
      }
    }

    const legendX = plot.left + groupIndex * 132;
    const legend = svgEl("g", { transform: `translate(${legendX}, ${height - 18})` });
    legend.append(svgEl("circle", { cx: 0, cy: -4, r: 5, fill: color }));
    const text = svgEl("text", { x: 12, y: 0, fill: "#3d474f", "font-size": 12 });
    text.textContent = name;
    legend.append(text);
    els.chart.append(legend);
  });

  const xLabel = svgEl("text", { x: (plot.left + plot.right) / 2, y: height - 16, "text-anchor": "middle", fill: "#172026", "font-size": 13, "font-weight": 700 });
  xLabel.textContent = x;
  els.chart.append(xLabel);

  const yLabel = svgEl("text", { x: 18, y: (plot.top + plot.bottom) / 2, transform: `rotate(-90 18 ${(plot.top + plot.bottom) / 2})`, "text-anchor": "middle", fill: "#172026", "font-size": 13, "font-weight": 700 });
  yLabel.textContent = y;
  els.chart.append(yLabel);
}

function renderAll() {
  updateMetrics();
  renderTable();
  renderStats();
  renderChart();
}

els.loadButton.addEventListener("click", () => {
  try {
    loadData(els.csvInput.value);
  } catch (error) {
    els.loadStatus.textContent = error.message;
  }
});

els.clearButton.addEventListener("click", () => {
  els.csvInput.value = "";
  els.loadStatus.textContent = "Input cleared.";
});

els.sampleButton.addEventListener("click", () => {
  els.csvInput.value = sampleCsv;
  loadData(sampleCsv);
});

els.fileInput.addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  const text = await file.text();
  els.csvInput.value = text;
  loadData(text);
});

[els.chartType, els.xColumn, els.yColumn, els.groupColumn, els.showTrend].forEach((control) => {
  control.addEventListener("change", renderAll);
});

els.exportButton.addEventListener("click", () => {
  const blob = new Blob([els.chart.outerHTML], { type: "image/svg+xml" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "research-chart.svg";
  link.click();
  URL.revokeObjectURL(url);
});

els.csvInput.value = sampleCsv;
loadData(sampleCsv);
