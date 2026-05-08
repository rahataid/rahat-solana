'use client'

import { useQuery } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import { projectsApi, sensorApi, triggerApi } from '@/lib/api'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
  Legend,
} from 'recharts'
import { format } from 'date-fns'
import { Download, Waves, Thermometer } from 'lucide-react'

interface Reading {
  id: string
  value: number
  metric: string
  recordedAt: string
}

const triggerLineColors: Record<string, string> = {
  ARMED: '#f97316',
  FIRED: '#ef4444',
  DISMISSED: '#94a3b8',
}

export default function ForecastPage() {
  const { id } = useParams<{ id: string }>()

  const { data: project } = useQuery({
    queryKey: ['project', id],
    queryFn: async () => {
      const res = await projectsApi.get(id)
      return res.data as { sensor?: { id: string; name: string; type: string; location: string } }
    },
  })

  const metric =
    project?.sensor?.type === 'RIVER_GAUGE'
      ? 'water_level_meters'
      : 'heat_index_celsius'

  const { data: historicalReadings } = useQuery<Reading[]>({
    queryKey: ['sensor-readings', project?.sensor?.id, metric],
    queryFn: async () => {
      const res = await sensorApi.getReadings(project!.sensor!.id, metric, 168)
      return res.data
    },
    enabled: !!project?.sensor?.id,
  })

  const { data: forecastReadings } = useQuery<Reading[]>({
    queryKey: ['sensor-forecast', project?.sensor?.id, metric],
    queryFn: async () => {
      const res = await sensorApi.getForecast(project!.sensor!.id, metric)
      return res.data
    },
    enabled: !!project?.sensor?.id,
  })

  const { data: triggers } = useQuery({
    queryKey: ['triggers', id],
    queryFn: async () => {
      const res = await triggerApi.listByProject(id)
      return res.data as Array<{ id: string; name: string; threshold: number; status: string; metric: string }>
    },
    enabled: !!id,
  })

  // Merge historical + forecast for chart
  const chartData = [
    ...(historicalReadings ?? []).map((r) => ({
      time: format(new Date(r.recordedAt), 'MMM d HH:mm'),
      actual: r.value,
      forecast: null as number | null,
    })),
    ...(forecastReadings ?? []).map((r) => ({
      time: format(new Date(r.recordedAt), 'MMM d HH:mm'),
      actual: null as number | null,
      forecast: r.value,
    })),
  ]

  const latestReading = historicalReadings?.[historicalReadings.length - 1]
  const isHeat = metric === 'heat_index_celsius'

  const downloadCSV = () => {
    const rows = [
      ['Time', 'Value', 'Metric', 'Type'],
      ...(historicalReadings ?? []).map((r) => [
        r.recordedAt,
        r.value,
        r.metric,
        'actual',
      ]),
      ...(forecastReadings ?? []).map((r) => [
        r.recordedAt,
        r.value,
        r.metric,
        'forecast',
      ]),
    ]
    const csv = rows.map((r) => r.join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `sensor-data-${id}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="p-6 max-w-5xl space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-800">Forecast Data</h2>
          {project?.sensor && (
            <p className="text-sm text-slate-500">
              {project.sensor.name} · {project.sensor.location}
            </p>
          )}
        </div>
        <button
          onClick={downloadCSV}
          className="flex items-center gap-1.5 border border-slate-300 text-slate-700 px-3 py-2 rounded-lg text-sm hover:bg-slate-50"
        >
          <Download size={14} /> Export CSV
        </button>
      </div>

      {/* Current reading gauge */}
      {latestReading && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-center gap-5">
          <div className={`p-4 rounded-xl ${isHeat ? 'bg-orange-100' : 'bg-blue-100'}`}>
            {isHeat ? (
              <Thermometer size={28} className="text-orange-600" />
            ) : (
              <Waves size={28} className="text-blue-600" />
            )}
          </div>
          <div>
            <p className="text-3xl font-bold text-slate-800">
              {latestReading.value}
              <span className="text-lg text-slate-400 ml-1">{isHeat ? '°C' : 'm'}</span>
            </p>
            <p className="text-sm text-slate-500">
              {isHeat ? 'Heat Index' : 'River Water Level'} · Last reading:{' '}
              {format(new Date(latestReading.recordedAt), 'MMM d, HH:mm')}
            </p>
          </div>
        </div>
      )}

      {/* Chart */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h3 className="font-medium text-slate-800 mb-4">
          7-Day Historical + 24h Forecast
        </h3>
        {chartData.length === 0 ? (
          <div className="h-64 flex items-center justify-center text-slate-400">
            {project?.sensor ? 'Loading sensor data…' : 'No sensor linked to this project'}
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis
                dataKey="time"
                tick={{ fontSize: 11, fill: '#94a3b8' }}
                interval={Math.floor(chartData.length / 8)}
              />
              <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
              <Tooltip
                contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e2e8f0' }}
              />
              <Legend iconSize={10} wrapperStyle={{ fontSize: 12 }} />
              <Line
                type="monotone"
                dataKey="actual"
                stroke="#3b82f6"
                dot={false}
                strokeWidth={2}
                name="Actual"
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="forecast"
                stroke="#8b5cf6"
                dot={false}
                strokeWidth={2}
                strokeDasharray="5 5"
                name="Forecast"
                connectNulls={false}
              />
              {/* Trigger threshold lines */}
              {triggers
                ?.filter((t) => t.metric === metric)
                .map((t) => (
                  <ReferenceLine
                    key={t.id}
                    y={t.threshold}
                    stroke={triggerLineColors[t.status] ?? '#94a3b8'}
                    strokeDasharray="4 2"
                    label={{
                      value: `${t.name} (${t.threshold})`,
                      position: 'insideTopRight',
                      fontSize: 10,
                      fill: triggerLineColors[t.status] ?? '#94a3b8',
                    }}
                  />
                ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Trigger thresholds legend */}
      {triggers?.filter((t) => t.metric === metric).length ? (
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <h3 className="text-sm font-medium text-slate-700 mb-2">Trigger Thresholds</h3>
          <div className="flex flex-wrap gap-3">
            {triggers.filter((t) => t.metric === metric).map((t) => (
              <div key={t.id} className="flex items-center gap-2 text-xs text-slate-600">
                <span
                  className="inline-block w-4 h-0.5"
                  style={{ backgroundColor: triggerLineColors[t.status] ?? '#94a3b8' }}
                />
                {t.name}: {t.threshold} ({t.status})
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
