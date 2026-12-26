import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import { useAppStore } from '@/store/useAppStore';

export interface ChartDatum {
  label: string;
  value: number;
  color?: string;
}

export function WeeklyBarChart({
  data,
  height = 152,
  defaultColor = '#4f46e5',
}: {
  data: ChartDatum[];
  height?: number;
  defaultColor?: string;
}) {
  const { themeMode } = useAppStore();
  const isDark = themeMode === 'dark';
  const valueColor = isDark ? '#f8fafc' : '#0f172a';
  const labelColor = isDark ? '#94a3b8' : '#64748b';
  const trackColor = isDark ? '#1e293b' : '#f1f5f9';

  const maxVal = Math.max(1, ...data.map((d) => d.value));
  const width = 320;
  const barGap = 12;
  const chartBottom = height - 28;
  const barMaxHeight = chartBottom - 24;
  const barWidth = Math.max(18, (width - barGap * (data.length + 1)) / Math.max(1, data.length));

  return (
    <View className="w-full items-center">
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {data.map((item, index) => {
          const h = Math.max(6, (item.value / maxVal) * barMaxHeight);
          const x = barGap + index * (barWidth + barGap);
          const y = chartBottom - h;

          return (
            <React.Fragment key={item.label}>
              <Rect
                x={x}
                y={chartBottom - barMaxHeight}
                width={barWidth}
                height={barMaxHeight}
                rx={8}
                fill={trackColor}
              />
              <SvgText
                x={x + barWidth / 2}
                y={y - 7}
                fontSize="11"
                fontWeight="700"
                fill={valueColor}
                textAnchor="middle"
              >
                {item.value}
              </SvgText>
              <Rect
                x={x}
                y={y}
                width={barWidth}
                height={h}
                rx={8}
                fill={item.color || defaultColor}
              />
              <SvgText
                x={x + barWidth / 2}
                y={height - 8}
                fontSize="11"
                fontWeight="600"
                fill={labelColor}
                textAnchor="middle"
              >
                {item.label}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
      {data.length === 0 ? (
        <Text className="text-xs text-muted">No chart data available yet.</Text>
      ) : null}
    </View>
  );
}
