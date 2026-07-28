export const CHART_COLORS = [
  "#059669",
  "#3b82f6",
  "#f59e0b",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
  "#6366f1",
  "#f97316",
];

export const EMERALD = "#059669";
export const EMERALD_LIGHT = "#34d399";

export function chartColor(index) {
  return CHART_COLORS[index % CHART_COLORS.length];
}

export const tooltipStyle = {
  borderRadius: "0.75rem",
  border: "1px solid hsl(var(--border))",
  boxShadow: "0 10px 30px -10px rgba(0,0,0,0.15)",
  fontSize: "13px",
  padding: "10px 14px",
};