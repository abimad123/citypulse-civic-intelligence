import React, { useEffect, useMemo, useState } from 'react';
import Map, { Marker, NavigationControl, Source, Layer } from 'react-map-gl/maplibre';
import 'maplibre-gl/dist/maplibre-gl.css';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  CalendarCheck2,
  CheckCircle2,
  ChevronRight,
  Info,
  Layers,
  MapPin,
  Scale,
  TrendingUp,
  X,
} from 'lucide-react';
import type { CivicCategory, CivicComplaint, Department } from '../types/civic';
import { fetchGeoComplaints, fetchHotspots, fetchWardAnalytics, USE_MOCK_API } from '../services/api';

export interface GisHotspotMapProps {
  complaints: CivicComplaint[];
  onInspectComplaint?: (id: string) => void;
}

type MapMode = 'clusters' | 'fairness' | 'forecast';

const CITY_PRESETS = [
  { id: 'ludhiana', name: 'Ludhiana', lat: 30.901, lng: 75.8573, zoom: 14.2 },
  { id: 'delhi', name: 'Delhi NCR', lat: 28.6139, lng: 77.209, zoom: 11.5 },
  { id: 'mumbai', name: 'Mumbai', lat: 19.076, lng: 72.8777, zoom: 11.5 },
  { id: 'bengaluru', name: 'Bengaluru', lat: 12.9716, lng: 77.5946, zoom: 11.5 },
  { id: 'kollam', name: 'Kollam', lat: 8.8932, lng: 76.6141, zoom: 12.5 },
];

const CATEGORY_PILLS: { id: 'ALL' | CivicCategory; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'Pothole', label: 'Pothole' },
  { id: 'Garbage Accumulation', label: 'Garbage' },
  { id: 'Damaged Streetlight', label: 'Streetlight' },
  { id: 'Water Leakage', label: 'Water Leak' },
  { id: 'Drainage Problem', label: 'Drainage' },
];

const FALLBACK_THUMBS: Record<CivicCategory, string> = {
  Pothole:
    'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=300&q=75',
  'Garbage Accumulation':
    'https://images.unsplash.com/photo-1605600659908-0ef719419d41?auto=format&fit=crop&w=300&q=75',
  'Damaged Streetlight':
    'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=300&q=75',
  'Water Leakage':
    'https://images.unsplash.com/photo-1542013936693-884638332954?auto=format&fit=crop&w=300&q=75',
  'Drainage Problem':
    'https://images.unsplash.com/photo-1584467541268-b040f83be3fd?auto=format&fit=crop&w=300&q=75',
};

const WARD_BIAS_FACTOR: Record<string, { populationK: number; underReportMultiplier: number; forecastFault: string }> = {
  'Gill Road': { populationK: 84, underReportMultiplier: 1.45, forecastFault: 'Road Pothole' },
  'Focal Point': { populationK: 96, underReportMultiplier: 1.65, forecastFault: 'Drainage Overflow' },
  Dugri: { populationK: 78, underReportMultiplier: 1.35, forecastFault: 'Streetlight Outage' },
  'Sarabha Nagar': { populationK: 62, underReportMultiplier: 1.05, forecastFault: 'Garbage Accumulation' },
  'Model Town': { populationK: 58, underReportMultiplier: 1.0, forecastFault: 'Road Pothole' },
  'Civil Lines': { populationK: 51, underReportMultiplier: 0.95, forecastFault: 'Water Pipeline Leak' },
};

const CARTO_LIGHT_STYLE = {
  version: 8 as const,
  sources: {
    'carto-light': {
      type: 'raster' as const,
      tiles: [
        'https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png',
        'https://b.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png',
        'https://c.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png',
      ],
      tileSize: 256,
      attribution: '&copy; OpenStreetMap &copy; CARTO',
    },
  },
  layers: [
    {
      id: 'carto-light-layer',
      type: 'raster' as const,
      source: 'carto-light',
      minzoom: 0,
      maxzoom: 20,
    },
  ],
};

export const GisHotspotMap: React.FC<GisHotspotMapProps> = ({
  complaints,
  onInspectComplaint,
}) => {
  const [mode, setMode] = useState<MapMode>('clusters');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | CivicCategory>('ALL');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [stageFilter, setStageFilter] = useState('OPEN');
  const [wardId, setWardId] = useState('');
  const [wardRows, setWardRows] = useState<{ wardId?: string | null; ward: string; total?: number }[]>([]);
  const [liveRows, setLiveRows] = useState<CivicComplaint[]>([]);
  const [hotRows, setHotRows] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [cityId, setCityId] = useState<string>('ludhiana');
  const [showGuide, setShowGuide] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(complaints[0]?.id ?? null);
  const [scheduledWards, setScheduledWards] = useState<Record<string, boolean>>({});
  const [viewState, setViewState] = useState({
    latitude: CITY_PRESETS[0].lat,
    longitude: CITY_PRESETS[0].lng,
    zoom: CITY_PRESETS[0].zoom,
  });

  useEffect(() => {
    if (USE_MOCK_API) return;
    let live = true;
    fetchWardAnalytics().then((v) => {
      const rows = v && typeof v === 'object' && 'wards' in v && Array.isArray((v as { wards?: unknown[] }).wards) ? (v as { wards: { wardId?: string; ward: string }[] }).wards : [];
      if (live) setWardRows(rows);
    }).catch(() => { if (live) setWardRows([]); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (USE_MOCK_API) return;
    let live = true;
    const q = new URLSearchParams();
    if (categoryFilter !== 'ALL') q.set('category', categoryFilter);
    if (priorityFilter) q.set('priority', priorityFilter);
    const stages = stageFilter === 'OPEN' ? 'Submitted,AI Analyzed,Authority Verified,Assigned to Field,In Progress,Verification Uploaded' : stageFilter === 'RESOLVED' ? 'Resolved' : stageFilter === 'CLOSED' ? 'Closed' : '';
    if (stages) q.set('stage', stages);
    if (wardId) q.set('wardId', wardId);
    setBusy(true);
    setErr('');
    Promise.all([
      fetchGeoComplaints(q),
      fetchHotspots(new URLSearchParams([...q.entries()].filter(([k]) => k !== 'priority' && k !== 'wardId'))),
    ]).then(([geo, hot]) => {
      if (!live) return;
      const features = Array.isArray(geo.features) ? geo.features as Record<string, unknown>[] : [];
      const rows = features.map((f) => {
        const p = f.properties && typeof f.properties === 'object' ? f.properties as Record<string, unknown> : {};
        const g = f.geometry && typeof f.geometry === 'object' ? f.geometry as { coordinates?: unknown[] } : {};
        const coords = Array.isArray(g.coordinates) ? g.coordinates : [];
        const id = String(f.id ?? '');
        const old = complaints.find((c) => c.id === id);
        return {
          ...(old ?? {} as CivicComplaint), id, ticketNumber: String(p.ticketNumber ?? old?.ticketNumber ?? ''),
          title: String(p.title ?? old?.title ?? 'Civic report'), category: String(p.category ?? old?.category ?? 'Unclassified') as CivicCategory,
          priority: String(p.priority ?? old?.priority ?? 'P3 Medium') as CivicComplaint['priority'],
          stage: String(p.stage ?? old?.stage ?? 'Submitted') as CivicComplaint['stage'],
          ward: String(p.ward ?? old?.ward ?? ''), department: String(p.department ?? old?.department ?? 'Roads & Public Works') as Department,
          lat: Number(coords[1] ?? 0), lng: Number(coords[0] ?? 0),
          slaHoursRemaining: p.slaHoursRemaining == null ? old?.slaHoursRemaining ?? null : Number(p.slaHoursRemaining),
          slaDeadline: typeof p.slaDueAt === 'string' ? p.slaDueAt : old?.slaDeadline ?? null,
          imageUrls: old?.imageUrls ?? [], imageUrl: old?.imageUrl ?? '',
          description: old?.description ?? '', afterImageUrl: old?.afterImageUrl ?? '',
          visionConfidence: old?.visionConfidence ?? null, nlpConfidence: old?.nlpConfidence ?? null,
          fusionScore: old?.fusionScore ?? null, createdAt: String(p.submittedAt ?? old?.createdAt ?? new Date().toISOString()),
          auditLogs: old?.auditLogs ?? [],
        };
      });
      setLiveRows(rows);
      setHotRows(hot as Record<string, unknown>);
      if (!rows.some((c) => c.id === selectedId)) setSelectedId(rows[0]?.id ?? null);
    }).catch((e) => {
      if (live) { setLiveRows([]); setErr(e instanceof Error ? e.message : 'Unable to load map data.'); }
    }).finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [categoryFilter, priorityFilter, stageFilter, wardId, complaints]);

  const openComplaints = useMemo(
    () =>
      (USE_MOCK_API ? complaints : liveRows).filter((c) => {
        if (!USE_MOCK_API) return true;
        if (c.stage === 'Resolved' || c.stage === 'Closed') return false;
        if (categoryFilter !== 'ALL' && c.category !== categoryFilter) return false;
        return true;
      }),
    [complaints, liveRows, categoryFilter]
  );

  const selectedTicket = useMemo(
    () => openComplaints.find((c) => c.id === selectedId) ?? openComplaints[0] ?? null,
    [openComplaints, selectedId]
  );

  const clusterGeoJson = useMemo(() => {
    if (!USE_MOCK_API && hotRows) {
      const clusters = Array.isArray(hotRows.clusters) ? hotRows.clusters as Record<string, unknown>[] : [];
      return { type: 'FeatureCollection' as const, features: clusters.map((c) => {
        const center = c.centroid && typeof c.centroid === 'object' ? c.centroid as { lat?: number; lng?: number } : {};
        return { type: 'Feature' as const, properties: { ward: `Cluster ${String(c.clusterId ?? '')}`, count: Number(c.complaintCount ?? 0), hasP1: 0 }, geometry: { type: 'Point' as const, coordinates: [Number(center.lng ?? 0), Number(center.lat ?? 0)] } };
      }) };
    }
    const wardGroups: Record<string, CivicComplaint[]> = {};
    openComplaints.forEach((c) => {
      if (!wardGroups[c.ward]) wardGroups[c.ward] = [];
      wardGroups[c.ward].push(c);
    });

    const features = Object.entries(wardGroups)
      .filter(([, items]) => items.length > 0)
      .map(([ward, items]) => {
        const avgLat = items.reduce((s, x) => s + x.lat, 0) / items.length;
        const avgLng = items.reduce((s, x) => s + x.lng, 0) / items.length;
        const hasP1 = items.some((x) => x.priority === 'P1 Critical');
        return {
          type: 'Feature' as const,
          properties: {
            ward,
            count: items.length,
            hasP1: hasP1 ? 1 : 0,
          },
          geometry: {
            type: 'Point' as const,
            coordinates: [avgLng, avgLat],
          },
        };
      });

    return {
      type: 'FeatureCollection' as const,
      features,
    };
  }, [openComplaints, hotRows]);

  const fairnessRanking = useMemo(() => {
    if (!USE_MOCK_API) return wardRows.map((w) => ({ ward: w.ward, rawCount: Number(w.total ?? 0) || 0, populationK: 0, adjustedScore: Math.min(99, Number(w.total ?? 0) || 0), underReported: false }));
    const wards = Array.from(new Set([...Object.keys(WARD_BIAS_FACTOR), ...complaints.map((c) => c.ward)]));
    return wards
      .map((ward) => {
        const items = complaints.filter((c) => c.ward === ward);
        const rawCount = items.length;
        const meta = WARD_BIAS_FACTOR[ward] || {
          populationK: 65,
          underReportMultiplier: 1.2,
          forecastFault: 'Road Pothole',
        };
        const p1Bonus = items.filter((c) => c.priority === 'P1 Critical').length * 14;
        const adjustedScore = Math.min(
          99,
          Math.round(rawCount * 16 * meta.underReportMultiplier + p1Bonus + 18)
        );
        return {
          ward,
          rawCount,
          populationK: meta.populationK,
          adjustedScore,
          underReported: meta.underReportMultiplier >= 1.3,
        };
      })
      .sort((a, b) => b.adjustedScore - a.adjustedScore);
  }, [complaints, wardRows]);

  const forecastList = useMemo(() => {
    const wards = Array.from(new Set([...Object.keys(WARD_BIAS_FACTOR), ...complaints.map((c) => c.ward)]));
    return wards
      .map((ward) => {
        const items = complaints.filter((c) => c.ward === ward);
        const meta = WARD_BIAS_FACTOR[ward] || {
          populationK: 65,
          underReportMultiplier: 1.2,
          forecastFault: 'Road Pothole',
        };
        const p1Count = items.filter((c) => c.priority === 'P1 Critical').length;
        const riskScore = Math.min(96, Math.round(42 + items.length * 12 + p1Count * 15));
        const riskLevel =
          riskScore >= 75 ? 'High Risk' : riskScore >= 55 ? 'Moderate' : 'Stable';
        const confidence = Math.min(95, 78 + items.length * 3);
        return {
          ward,
          riskScore,
          riskLevel,
          predictedFault: items[0]?.category || meta.forecastFault,
          confidence,
        };
      })
      .sort((a, b) => b.riskScore - a.riskScore);
  }, [complaints]);

  const handleCityJump = (id: string) => {
    setCityId(id);
    const preset = CITY_PRESETS.find((c) => c.id === id);
    if (preset) {
      setViewState({
        latitude: preset.lat,
        longitude: preset.lng,
        zoom: preset.zoom,
      });
    }
  };

  const getPinColor = (c: CivicComplaint) => {
    if (c.priority === 'P1 Critical') return '#C23B22';
    if (c.priority === 'P2 High') return '#D97706';
    return '#1F4FE0';
  };

  const getThumbUrl = (c: CivicComplaint) => {
    if (c.imageUrl && !c.imageUrl.includes('key=***')) return c.imageUrl;
    return FALLBACK_THUMBS[c.category] || FALLBACK_THUMBS.Pothole;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 space-y-5 antialiased">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-[#E3E8EE]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F1B2A]">
            GIS Hotspot &amp; Predictive Dispatch Map
          </h1>
          <p className="text-sm text-[#44546A] mt-1">
            Spatial clustering, fairness-adjusted ward prioritization, and 7-day preventive forecasting
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={cityId}
            onChange={(e) => handleCityJump(e.target.value)}
            aria-label="Select city"
            className="min-h-[40px] rounded-lg border border-[#DDE3EA] bg-white px-3 py-2 text-xs font-semibold text-[#0F1B2A] focus:border-[#1F4FE0] focus:outline-none"
          >
            {CITY_PRESETS.map((city) => (
              <option key={city.id} value={city.id}>
                {city.name}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-lg border border-[#E3E8EE] bg-[#F5F7FA] p-1 overflow-x-auto max-w-full">
            {(
              [
                { id: 'clusters', label: 'Live Issue Clusters', icon: Layers },
                { id: 'fairness', label: 'Fairness & Bias Need', icon: Scale },
                { id: 'forecast', label: '7-Day Risk Forecast', icon: TrendingUp },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className={`relative inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active ? 'text-[#0F1B2A]' : 'text-[#5B6B7C] hover:text-[#0F1B2A]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="gis-mode-pill"
                      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                      className="absolute inset-0 rounded-md bg-white border border-[#DDE3EA]"
                    />
                  )}
                  <Icon className="w-3.5 h-3.5 relative z-10 text-[#1F4FE0]" strokeWidth={1.75} />
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {showGuide && (
        <div className="rounded-xl border border-[#DDE3EA] bg-[#F5F7FA] px-4 py-3 flex items-start sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 text-xs sm:text-sm text-[#44546A]">
            <Info className="w-4 h-4 text-[#1F4FE0] shrink-0 mt-0.5 sm:mt-0" strokeWidth={1.75} />
            <span>
              <strong className="text-[#0F1B2A]">How to Use This Map:</strong> Pinpoint complaint
              clusters, adjust for under-reported neighborhoods, and dispatch preventive crews using
              7-day risk forecasts.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowGuide(false)}
            aria-label="Dismiss guide"
            className="p-1 rounded-md text-[#5B6B7C] hover:text-[#0F1B2A] hover:bg-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
      )}

      <div className="flex items-center gap-2 overflow-x-auto whitespace-nowrap pb-1">
        {CATEGORY_PILLS.map((pill) => {
          const active = categoryFilter === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => setCategoryFilter(pill.id)}
              className={`min-h-[38px] rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                active
                  ? 'border-[#1F4FE0] bg-[#1F4FE0] text-white'
                  : 'border-[#DDE3EA] bg-white text-[#44546A] hover:bg-[#F5F7FA] hover:text-[#0F1B2A]'
              }`}
            >
              {pill.label}
            </button>
          );
        })}
      </div>

      {!USE_MOCK_API && <div className="flex flex-wrap gap-2">
        <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} aria-label="Filter by severity" className="min-h-9 rounded-lg border border-[#DDE3EA] bg-white px-3 text-xs text-[#0F1B2A]"><option value="">All priorities</option><option>P1 Critical</option><option>P2 High</option><option>P3 Medium</option><option>P4 Low</option></select>
        <select value={stageFilter || 'OPEN'} onChange={(e) => setStageFilter(e.target.value === 'OPEN' ? 'OPEN' : e.target.value)} aria-label="Filter by status" className="min-h-9 rounded-lg border border-[#DDE3EA] bg-white px-3 text-xs text-[#0F1B2A]"><option value="OPEN">Open statuses</option><option value="RESOLVED">Resolved</option><option value="CLOSED">Closed</option><option value="ALL">All statuses</option></select>
        <select value={wardId} onChange={(e) => setWardId(e.target.value)} aria-label="Filter by ward" className="min-h-9 rounded-lg border border-[#DDE3EA] bg-white px-3 text-xs text-[#0F1B2A]"><option value="">All wards</option>{wardRows.filter((w) => w.wardId).map((w) => <option key={String(w.wardId)} value={String(w.wardId)}>{w.ward}</option>)}</select>
        {busy && <span className="self-center text-xs text-[#5B6B7C]">Refreshing live map…</span>}
      </div>}
      {err && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 rounded-xl border border-[#DDE3EA] bg-white overflow-hidden">
          <div className="relative h-[340px] lg:h-[560px] w-full">
            <Map
              {...viewState}
              onMove={(evt) => setViewState(evt.viewState)}
              mapStyle={CARTO_LIGHT_STYLE}
              style={{ width: '100%', height: '100%' }}
            >
              <NavigationControl position="top-right" />

              {mode === 'clusters' && (USE_MOCK_API || (!priorityFilter && !wardId)) && (
                <Source id="ward-clusters" type="geojson" data={clusterGeoJson}>
                  <Layer
                    id="cluster-rings"
                    type="circle"
                    paint={{
                      'circle-radius': ['+', 22, ['*', ['get', 'count'], 8]],
                      'circle-color': [
                        'case',
                        ['==', ['get', 'hasP1'], 1],
                        '#C23B22',
                        '#1F4FE0',
                      ],
                      'circle-opacity': 0.14,
                      'circle-stroke-width': 1.5,
                      'circle-stroke-color': [
                        'case',
                        ['==', ['get', 'hasP1'], 1],
                        '#C23B22',
                        '#1F4FE0',
                      ],
                      'circle-stroke-opacity': 0.45,
                    }}
                  />
                </Source>
              )}

              {openComplaints.map((c) => {
                const isSelected = selectedTicket?.id === c.id;
                const color = getPinColor(c);
                return (
                  <Marker
                    key={c.id}
                    latitude={c.lat}
                    longitude={c.lng}
                    anchor="bottom"
                    onClick={(e) => {
                      e.originalEvent.stopPropagation();
                      setSelectedId(c.id);
                    }}
                  >
                    <button
                      type="button"
                      aria-label={`Select ${c.id}`}
                      className={`group flex flex-col items-center cursor-pointer transition-transform ${
                        isSelected ? 'scale-115' : 'hover:scale-110'
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 items-center justify-center rounded-full border-2 border-white shadow-sm ${
                          isSelected ? 'ring-2 ring-[#0F1B2A]' : ''
                        }`}
                        style={{ backgroundColor: color }}
                      >
                        <MapPin className="w-3.5 h-3.5 text-white" strokeWidth={2} />
                      </span>
                    </button>
                  </Marker>
                );
              })}
            </Map>

            <div className="absolute bottom-3 left-3 z-10 rounded-lg border border-[#DDE3EA] bg-white/95 px-3 py-2 flex flex-wrap items-center gap-3 text-[11px] font-semibold text-[#44546A]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#C23B22]" />
                P1 Critical
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" />
                P2 High
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#1F4FE0]" />
                P3 / P4
              </span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 space-y-4 lg:max-h-[560px] lg:overflow-y-auto pr-0.5">
          {mode === 'clusters' && (
            <>
              {selectedTicket ? (
                <div data-user-content="true" className="rounded-xl border border-[#DDE3EA] bg-white p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#1F4FE0] tabular-nums">
                      {selectedTicket.ticketNumber || selectedTicket.id}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                        selectedTicket.priority === 'P1 Critical'
                          ? 'bg-red-50 text-[#C23B22] border-red-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {selectedTicket.priority}
                    </span>
                  </div>

                  <div className="flex items-start gap-3">
                    <img
                      src={getThumbUrl(selectedTicket)}
                      alt={selectedTicket.category}
                      className="w-16 h-16 rounded-lg object-cover border border-[#DDE3EA] bg-[#F5F7FA] shrink-0"
                    />
                    <div className="min-w-0">
                      <h3 data-no-translate="true" className="text-sm font-bold text-[#0F1B2A] leading-snug">
                        {selectedTicket.title}
                      </h3>
                      <p data-no-translate="true" className="text-xs text-[#44546A] mt-1">
                        {selectedTicket.ward} • {selectedTicket.department}
                      </p>
                    </div>
                  </div>

                  <p data-no-translate="true" className="text-xs text-[#5B6B7C] leading-relaxed line-clamp-2">
                    {selectedTicket.description}
                  </p>
                  <p className="text-[11px] text-[#5B6B7C] font-mono tabular-nums">SLA remaining: {selectedTicket.slaHoursRemaining != null && Number.isFinite(selectedTicket.slaHoursRemaining) ? `${selectedTicket.slaHoursRemaining}h` : '—'} · AI confidence: {selectedTicket.fusionScore != null && Number.isFinite(selectedTicket.fusionScore) && selectedTicket.fusionScore > 0 ? `${Math.round(selectedTicket.fusionScore * 100)}%` : '—'}</p>

                  <button
                    type="button"
                    onClick={() => onInspectComplaint?.(selectedTicket.id)}
                    className="w-full min-h-[44px] rounded-xl bg-[#1F4FE0] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1840B8] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>Open in Command Drawer</span>
                    <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </div>
              ) : (
                <div className="rounded-xl border border-[#DDE3EA] bg-white p-6 text-center text-sm text-[#5B6B7C]">
                  {busy ? 'Loading live map results…' : 'No complaints match this ward and filter selection.'}
                </div>
              )}

              <div className="rounded-xl border border-[#DDE3EA] bg-white p-4 space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#5B6B7C]">
                  Active Incidents ({openComplaints.length})
                </h3>
                <div className="space-y-2">
                  {openComplaints.map((c) => {
                    const active = selectedTicket?.id === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSelectedId(c.id);
                          setViewState((v) => ({
                            ...v,
                            latitude: c.lat,
                            longitude: c.lng,
                          }));
                        }}
                        className={`w-full min-h-[44px] flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-[#1F4FE0] bg-[#EAF0FF]/60'
                            : 'border-[#E3E8EE] bg-[#F5F7FA] hover:bg-white'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-mono text-xs font-bold text-[#0F1B2A] tabular-nums">
                            {c.ticketNumber || c.id}
                          </p>
                          <p data-no-translate="true" className="text-xs text-[#44546A] truncate">{c.ward}</p>
                        </div>
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: getPinColor(c) }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {mode === 'fairness' && (
            <div className="space-y-3">
              <div className="rounded-xl border border-[#DDE3EA] bg-[#F5F7FA] p-4 text-xs text-[#44546A] leading-relaxed">
                <strong className="text-[#0F1B2A] block mb-1">{USE_MOCK_API ? 'Why Normalize for Reporting Bias?' : 'Ward Reporting Volume'}</strong>
                {USE_MOCK_API ? 'Raw complaint counts often favor affluent wards with higher smartphone adoption. The Population-Normalized Need Index adjusts for ward density so underserved areas receive proactive inspections.' : 'Live PostGIS analytics provide reported complaint totals and active workload. Population-adjusted need scoring is not available from the current backend.'}
              </div>

              {fairnessRanking.map((item) => (
                <div
                  key={item.ward}
                  className="rounded-xl border border-[#DDE3EA] bg-white p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-[#0F1B2A]">{item.ward}</h4>
                      <p className="text-xs text-[#5B6B7C]">
                        {USE_MOCK_API ? `Pop. ~${item.populationK}k • Raw Tickets: ${item.rawCount}` : `Raw reports: ${item.rawCount}`}
                      </p>
                    </div>
                    <span className="font-mono text-base font-bold text-[#1F4FE0] tabular-nums">
                      {item.rawCount}
                    </span>
                  </div>

                  <div className="h-2 w-full rounded-full bg-[#E3E8EE] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        item.underReported ? 'bg-[#C23B22]' : 'bg-[#1F4FE0]'
                      }`}
                      style={{ width: `${USE_MOCK_API ? item.adjustedScore : Math.min(100, item.rawCount)}%` }}
                    />
                  </div>

                  {item.underReported && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#C23B22]">
                      <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.75} />
                      Under-reported area • Proactive sweep advised
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          {mode === 'forecast' && !USE_MOCK_API && <div className="rounded-xl border border-[#DDE3EA] bg-[#F5F7FA] p-4 text-sm leading-relaxed text-[#44546A]">The live backend does not currently expose a 7-day forecast endpoint. This view is available in mock mode only.</div>}
          {mode === 'forecast' && USE_MOCK_API && (
            <div className="space-y-3">
              {forecastList.map((item) => {
                const isScheduled = Boolean(scheduledWards[item.ward]);
                return (
                  <div
                    key={item.ward}
                    className="rounded-xl border border-[#DDE3EA] bg-white p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-[#0F1B2A]">{item.ward}</h4>
                        <p className="text-xs text-[#44546A] mt-0.5">
                          Predicted: <strong className="text-[#0F1B2A]">{item.predictedFault}</strong>
                        </p>
                      </div>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                          item.riskLevel === 'High Risk'
                            ? 'bg-red-50 text-[#C23B22] border-red-200'
                            : item.riskLevel === 'Moderate'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-emerald-50 text-[#1E9E6A] border-emerald-200'
                        }`}
                      >
                        {item.riskLevel}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-[#5B6B7C] font-mono tabular-nums">
                      <span>Risk Score: {item.riskScore}/100</span>
                      <span>Confidence: {item.confidence}%</span>
                    </div>

                    <button
                      type="button"
                      disabled={isScheduled}
                      onClick={() =>
                        setScheduledWards((prev) => ({ ...prev, [item.ward]: true }))
                      }
                      className={`w-full min-h-[44px] rounded-xl px-4 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        isScheduled
                          ? 'border border-emerald-200 bg-emerald-50 text-[#1E9E6A]'
                          : 'bg-[#0F1B2A] text-white hover:bg-[#1F4FE0]'
                      }`}
                    >
                      {isScheduled ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
                          <span>Preventive Check Scheduled</span>
                        </>
                      ) : (
                        <>
                          <CalendarCheck2 className="w-4 h-4" strokeWidth={1.75} />
                          <span>Schedule Preventive Check</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
