// src/app/_analysis/AnalysisClientWrapper.tsx
'use client';

import { useMemo, useCallback, useReducer, Suspense, lazy } from 'react';
import AgencySelector from '../../components/AgencySelector';
import MetricCard from '../../components/MetricCard';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import ErrorBoundary from '../../components/ErrorBoundary';
import ComplexityRadarChart from '../../components/ComplexityRadarChart';
import {
  WordCountTooltipContent,
  ChecksumTooltipContent,
  ComplexityTooltipContent
} from '../../components/TooltipContent';
import { calculateTimeToRead } from '../../lib/timeToRead';

// Lazy load heavy components
const CrossCuttingAnalysis = lazy(() => import('../../components/CrossCuttingAnalysis'));

// State management types
interface LoadingState {
  wordCount: boolean;
  checksum: boolean;
  complexityScore: boolean;
  crossCutting: boolean;
}

interface AnalysisState {
  agencies: Agency[];
  selectedAgency: number | null;
  analysisData: AnalysisData;
  crossCuttingData: CrossCuttingData;
  aggregatedData: AnalysisData;
  loading: LoadingState;
  includeSubAgencies: boolean;
}

type AnalysisAction =
  | { type: 'SET_SELECTED_AGENCY'; payload: number | null }
  | { type: 'SET_ANALYSIS_DATA'; payload: Partial<AnalysisData> }
  | { type: 'SET_CROSS_CUTTING_DATA'; payload: CrossCuttingData }
  | { type: 'SET_AGGREGATED_DATA'; payload: Partial<AnalysisData> }
  | { type: 'SET_LOADING'; payload: Partial<LoadingState> }
  | { type: 'SET_INCLUDE_SUB_AGENCIES'; payload: boolean }
  | { type: 'RESET_ANALYSIS_DATA' }
  | { type: 'RESET_AGGREGATED_DATA' }
  | { type: 'RESET_CROSS_CUTTING_DATA' };

// Reducer function
function analysisReducer(state: AnalysisState, action: AnalysisAction): AnalysisState {
  switch (action.type) {
    case 'SET_SELECTED_AGENCY':
      return { ...state, selectedAgency: action.payload };

    case 'SET_ANALYSIS_DATA':
      return { ...state, analysisData: { ...state.analysisData, ...action.payload } };

    case 'SET_CROSS_CUTTING_DATA':
      return { ...state, crossCuttingData: action.payload };

    case 'SET_AGGREGATED_DATA':
      return { ...state, aggregatedData: { ...state.aggregatedData, ...action.payload } };

    case 'SET_LOADING':
      return { ...state, loading: { ...state.loading, ...action.payload } };

    case 'SET_INCLUDE_SUB_AGENCIES':
      return { ...state, includeSubAgencies: action.payload };

    case 'RESET_ANALYSIS_DATA':
      return { ...state, analysisData: {} };

    case 'RESET_AGGREGATED_DATA':
      return { ...state, aggregatedData: {} };

    case 'RESET_CROSS_CUTTING_DATA':
      return {
        ...state,
        crossCuttingData: {
          summary: {
            agencyName: '',
            totalCfrTitles: 0,
            sharedTitles: 0,
            exclusiveTitles: 0,
            highImpactShared: 0,
            sharedWithAgencies: 0,
            crossCuttingPercentage: 0,
          },
          crossCuttingTitles: [],
          selectedAgency: { id: 0, name: '', slug: '' },
        }
      };

    default:
      return state;
  }
}

// Initial state factory
function createInitialState(initialAgencies: Agency[]): AnalysisState {
  return {
    agencies: initialAgencies,
    selectedAgency: null,
    analysisData: {},
    crossCuttingData: {
      summary: {
        agencyName: '',
        totalCfrTitles: 0,
        sharedTitles: 0,
        exclusiveTitles: 0,
        highImpactShared: 0,
        sharedWithAgencies: 0,
        crossCuttingPercentage: 0,
      },
      crossCuttingTitles: [],
      selectedAgency: { id: 0, name: '', slug: '' },
    },
    aggregatedData: {},
    loading: {
      wordCount: false,
      checksum: false,
      complexityScore: false,
      crossCutting: false,
    },
    includeSubAgencies: false,
  };
}

interface Agency {
  id: number;
  name: string;
  slug: string;
  parentId?: number | null;
  parent?: {
    id: number;
    name: string;
    slug: string;
  } | null;
  children?: {
    id: number;
    name: string;
    slug: string;
  }[];
}

interface AnalysisData {
  wordCount?: number;
  checksum?: string;
  complexityScore?: number;
  relativeComplexityScore?: number;
  volumeWeight?: number;
  crossReferenceWeight?: number;
  technicalWeight?: number;
  avgSectionLengthWeight?: number;
  metrics?: {
    totalSections: number;
    totalWords: number;
    avgWordsPerSection: number;
    hierarchyDepth?: number;
  };
}

interface ApiAnalysisResult {
  agencyId?: number;
  wordCount?: number;
  checksum?: string;
  complexity_score?: number;
  relative_complexity_score?: number;
  hierarchy_depth?: number;
  cross_references?: number;
  technical_terms?: number;
  average_section_length?: number;
  calculation_details?: {
    total_sections: number;
    volume_weight?: number;
    cross_reference_weight?: number;
    technical_weight?: number;
    avg_section_length?: number;
    avg_section_length_weight?: number;
  };
}

interface CrossCuttingData {
  summary: {
    agencyName: string;
    totalCfrTitles: number;
    sharedTitles: number;
    exclusiveTitles: number;
    highImpactShared: number;
    sharedWithAgencies: number;
    crossCuttingPercentage: number;
  };
  crossCuttingTitles: Array<{
    cfrNumber: number;
    name: string;
    agencyCount: number;
    agencies: Array<{ id: number; name: string; slug: string }>;
    sharedWith: Array<{ id: number; name: string; slug: string }>;
    impactLevel: 'HIGH' | 'MEDIUM' | 'LOW';
    isShared: boolean;
  }>;
  selectedAgency: {
    id: number;
    name: string;
    slug: string;
  };
}

interface AnalysisClientWrapperProps {
  initialAgencies: Agency[];
}

type RawWeights = {
  volume: number;
  crossReference: number;
  technical: number;
  avgSectionLength: number;
};

function toFiniteNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function getLoadingPayload(endpoint: string, isLoading: boolean): Partial<LoadingState> | null {
  if (endpoint === 'word_count') return { wordCount: isLoading };
  if (endpoint === 'checksum') return { checksum: isLoading };
  if (endpoint === 'complexity_score') return { complexityScore: isLoading };
  return null;
}

function buildProportionalWeights(rawWeights: RawWeights): Omit<AnalysisData, 'metrics'> {
  const weightSum = rawWeights.volume + rawWeights.crossReference + rawWeights.technical + rawWeights.avgSectionLength;
  if (weightSum <= 0) {
    return {
      volumeWeight: 0,
      crossReferenceWeight: 0,
      technicalWeight: 0,
      avgSectionLengthWeight: 0
    };
  }

  return {
    volumeWeight: +(rawWeights.volume / weightSum * 100),
    crossReferenceWeight: +(rawWeights.crossReference / weightSum * 100),
    technicalWeight: +(rawWeights.technical / weightSum * 100),
    avgSectionLengthWeight: +(rawWeights.avgSectionLength / weightSum * 100)
  };
}

function buildMaxNormalizedWeights(rawWeights: RawWeights, maxWeights: RawWeights): Omit<AnalysisData, 'metrics'> {
  return {
    volumeWeight: maxWeights.volume > 0 ? +(rawWeights.volume / maxWeights.volume * 100) : 0,
    crossReferenceWeight: maxWeights.crossReference > 0 ? +(rawWeights.crossReference / maxWeights.crossReference * 100) : 0,
    technicalWeight: maxWeights.technical > 0 ? +(rawWeights.technical / maxWeights.technical * 100) : 0,
    avgSectionLengthWeight: maxWeights.avgSectionLength > 0 ? +(rawWeights.avgSectionLength / maxWeights.avgSectionLength * 100) : 0
  };
}

export default function AnalysisClientWrapper({
  initialAgencies
}: AnalysisClientWrapperProps) {
  // Use reducer for complex state management
  const [state, dispatch] = useReducer(analysisReducer, initialAgencies, createInitialState);

  // Destructure state for easier access
  const {
    agencies,
    selectedAgency,
    analysisData,
    crossCuttingData,
    aggregatedData,
    loading,
    includeSubAgencies
  } = state;

  console.log('Component render - current loading state:', loading);

  // Calculate cross-cutting severity score based on multiple factors
  const calculateCrossCuttingSeverity = useCallback((
    summary: CrossCuttingData['summary'],
    crossCuttingTitles: CrossCuttingData['crossCuttingTitles']
  ) => {
    if (!crossCuttingTitles.length) return { score: 0, level: 'MINIMAL' as const };

    // Factor 1: Impact distribution (weighted by impact level)
    const impactRaw = crossCuttingTitles.reduce((score: number, title) => {
      if (title.impactLevel === 'HIGH') return score + 3;
      if (title.impactLevel === 'MEDIUM') return score + 2;
      return score + 1; // LOW
    }, 0);

    // Normalize impact to 0-10 so it scales with the number of titles
    const maxImpactPerTitle = 3;
    const maxImpactScore = crossCuttingTitles.length * maxImpactPerTitle;
    const impactNormalized = maxImpactScore > 0 ? +(impactRaw / maxImpactScore * 10).toFixed(1) : 0;

    // Factor 2: Agency breadth (more agencies = higher complexity) - slightly reduced multiplier
    const agencyBreadthScore = Math.min(summary.sharedWithAgencies * 1.5, 10); // Cap at 10

    // Factor 3: Regulatory density (consider both shared and exclusive titles)
    const sharedDensity = summary.totalCfrTitles > 0
      ? +((summary.sharedTitles / summary.totalCfrTitles) * 10).toFixed(1)
      : 0;
    const exclusiveDensity = summary.totalCfrTitles > 0
      ? +((summary.exclusiveTitles / summary.totalCfrTitles) * 10).toFixed(1)
      : 0;
    // Combine shared and exclusive densities (equal weighting) into a single density score 0-10
    const densityScore = +( (sharedDensity + exclusiveDensity) / 2 ).toFixed(1);

    // Factor 4: High-impact concentration (normalized bonus 0-10)
    const highImpactBonus = crossCuttingTitles.length > 0
      ? Math.min((summary.highImpactShared / crossCuttingTitles.length) * 10, 10)
      : 0;

    // Weighted final score on a 0-10 scale (weights sum to 1)
    const rawScore = (impactNormalized * 0.35) + (agencyBreadthScore * 0.25) + (densityScore * 0.25) + (highImpactBonus * 0.15);

    const finalScore = Math.min(Math.round(rawScore), 10);

    // Determine severity level based on balanced ranges
    let level: 'MINIMAL' | 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
    if (finalScore < 1) level = 'MINIMAL';
    else if (finalScore < 3) level = 'LOW';
    else if (finalScore < 5) level = 'MODERATE';
    else if (finalScore < 7) level = 'HIGH';
    else level = 'CRITICAL';

    return { score: finalScore, level };
  }, []);

  const crossCuttingSeverity = useMemo(() =>
    calculateCrossCuttingSeverity(crossCuttingData.summary, crossCuttingData.crossCuttingTitles),
    [crossCuttingData.summary, crossCuttingData.crossCuttingTitles, calculateCrossCuttingSeverity]
  );

  // Helper function to get selected agency details
  const getSelectedAgencyDetails = useCallback(() => {
    return agencies.find(agency => agency.id === selectedAgency);
  }, [agencies, selectedAgency]);

  // Helper function to check if selected agency has children
  const selectedAgencyHasChildren = useCallback(() => {
    const agency = getSelectedAgencyDetails();
    return agency?.children && agency.children.length > 0;
  }, [getSelectedAgencyDetails]);

  const fetchAnalysis = useCallback(async (endpoint: string, agencyId?: number, skipLoadingState = false, existingWordCount?: number) => {
    const targetAgencyId = agencyId || selectedAgency;
    if (!targetAgencyId) return;

    // Set loading state based on endpoint (unless skipLoadingState is true)
    if (!skipLoadingState) {
      const loadingPayload = getLoadingPayload(endpoint, true);
      if (loadingPayload) {
        dispatch({ type: 'SET_LOADING', payload: loadingPayload });
      }
    }

    try {
      const url = `/api/analysis/${endpoint}/agency/${targetAgencyId}`;
      const res = await fetch(url);
      const data = await res.json();

      // Handle field mapping for complexity score API
      if (endpoint === 'complexity_score' && data.complexity_score !== undefined) {
        data.complexityScore = Math.round(data.complexity_score);
        data.relativeComplexityScore = Math.min(Math.round(data.relative_complexity_score || 0), 100);
        // Map raw weights from API
        const rawWeights: RawWeights = {
          volume: toFiniteNumber(data.calculation_details?.volume_weight),
          crossReference: toFiniteNumber(data.calculation_details?.cross_reference_weight),
          technical: toFiniteNumber(data.calculation_details?.technical_weight),
          avgSectionLength: toFiniteNumber(data.calculation_details?.avg_section_length_weight)
        };

        // Normalize each metric against global maxima so axes are comparable
        try {
          const maxRes = await fetch('/api/analysis/complexity_score/max-cached?bustCache=' + Date.now());
          if (maxRes.ok) {
              const maxData = await maxRes.json();
              const maxWeights: RawWeights = {
                volume: toFiniteNumber(maxData?.max_volume_weight),
                crossReference: toFiniteNumber(maxData?.max_cross_reference_weight),
                technical: toFiniteNumber(maxData?.max_technical_weight),
                avgSectionLength: toFiniteNumber(maxData?.max_avg_section_length_weight)
              };
              Object.assign(data, buildMaxNormalizedWeights(rawWeights, maxWeights));
          } else {
            // Fallback to proportional normalization if max endpoint fails
            Object.assign(data, buildProportionalWeights(rawWeights));
          }
        } catch {
          Object.assign(data, buildProportionalWeights(rawWeights));
        }

        // Ensure metrics structure exists for individual agencies
        if (data.calculation_details?.total_sections) {
          // Get current word count from state or data
          const currentWordCount = existingWordCount ?? data.wordCount ?? analysisData.wordCount ?? 0;
          data.metrics = {
            totalSections: data.calculation_details.total_sections,
            totalWords: currentWordCount,
            avgWordsPerSection: data.calculation_details.total_sections > 0 && currentWordCount > 0 ?
              Math.round(currentWordCount / data.calculation_details.total_sections) : 0,
            hierarchyDepth: data.hierarchy_depth || 3
          };
        }
      }

      dispatch({ type: 'SET_ANALYSIS_DATA', payload: data });
      return data as ApiAnalysisResult;
    } catch {
      console.error('Error fetching analysis');
      return null;
    } finally {
      // Clear loading state
      const loadingPayload = getLoadingPayload(endpoint, false);
      if (loadingPayload) {
        dispatch({ type: 'SET_LOADING', payload: loadingPayload });
      }
    }
  }, [selectedAgency, analysisData.wordCount]);

  const fetchCrossCuttingData = useCallback(async (agencyId: number, skipLoadingState = false) => {
    if (!skipLoadingState) {
      dispatch({ type: 'SET_LOADING', payload: { crossCutting: true } });
    }
    try {
      const response = await fetch(`/api/analysis/cross-cutting/agency/${agencyId}`);
      const data = await response.json();
      dispatch({ type: 'SET_CROSS_CUTTING_DATA', payload: data });
    } catch {
      console.error('Error fetching cross-cutting data');
    } finally {
      dispatch({ type: 'SET_LOADING', payload: { crossCutting: false } });
    }
  }, []);

  // Function to fetch aggregated data for parent and all children
  const fetchAggregatedAnalysis = useCallback(async (endpoint: string, parentAgencyId: number, existingWordCount?: number, skipLoadingState = false) => {
    // Set loading state based on endpoint (unless skipLoadingState is true)
    if (!skipLoadingState) {
      const loadingPayload = getLoadingPayload(endpoint, true);
      if (loadingPayload) {
        dispatch({ type: 'SET_LOADING', payload: loadingPayload });
      }
    }

    try {
      const composedResponse = await fetch(`/api/analysis/composed/agency/${parentAgencyId}`);
      if (!composedResponse.ok) {
        throw new Error(`Composed analysis fetch failed with status ${composedResponse.status}`);
      }

      const composedData = await composedResponse.json();

      if (endpoint === 'word_count') {
        dispatch({
          type: "SET_AGGREGATED_DATA",
          payload: {
            wordCount: composedData.wordCount,
            metrics: composedData.metrics
          }
        });
        return composedData.wordCount as number;
      }

      if (endpoint === 'checksum') {
        dispatch({
          type: "SET_AGGREGATED_DATA",
          payload: {
            checksum: composedData.checksum
          }
        });
        return;
      }

      if (endpoint === 'complexity_score') {
        const totalWords = existingWordCount || composedData.wordCount || aggregatedData.wordCount || 0;
        dispatch({
          type: "SET_AGGREGATED_DATA",
          payload: {
            complexityScore: composedData.complexityScore,
            relativeComplexityScore: composedData.relativeComplexityScore,
            volumeWeight: composedData.calculation_details?.volume_weight || 0,
            crossReferenceWeight: composedData.calculation_details?.cross_reference_weight || 0,
            technicalWeight: composedData.calculation_details?.technical_weight || 0,
            avgSectionLengthWeight: composedData.calculation_details?.avg_section_length_weight || 0,
            metrics: {
              totalSections: composedData.metrics?.totalSections || 0,
              totalWords,
              avgWordsPerSection: composedData.metrics?.avgWordsPerSection || 0,
              hierarchyDepth: composedData.metrics?.hierarchyDepth || 3
            }
          }
        });
      }
    } catch {
      console.error('Error fetching aggregated analysis');
    } finally {
      // Clear loading state
      const loadingPayload = getLoadingPayload(endpoint, false);
      if (loadingPayload) {
        dispatch({ type: 'SET_LOADING', payload: loadingPayload });
      }
    }
  }, [aggregatedData.wordCount]);

  // Helper function to get the data to display (individual or aggregated)
  const getDisplayData = useCallback(() => {
    const shouldUseAggregated = includeSubAgencies && selectedAgencyHasChildren();

    if (shouldUseAggregated) {
      // Only return aggregated data if it has actual data (not empty)
      if (aggregatedData.wordCount !== undefined) {
        return aggregatedData;
      }
      // If aggregated data is still loading, return empty object to show loading states
      return {};
    }

    return analysisData;
  }, [includeSubAgencies, selectedAgencyHasChildren, aggregatedData, analysisData]);

  // Function to handle toggle change
  const handleAggregationToggle = useCallback(async (checked: boolean) => {
    dispatch({ type: "SET_INCLUDE_SUB_AGENCIES", payload: checked });

    if (!selectedAgency) return;

    // Get agency details directly instead of relying on state
    const selectedAgencyData = agencies.find(agency => agency.id === selectedAgency);
    const hasChildren = selectedAgencyData?.children && selectedAgencyData.children.length > 0;

    if (checked && hasChildren) {
      // Fetch aggregated data in correct order - word count first, then complexity
      dispatch({ type: "RESET_AGGREGATED_DATA" });

      // Set all loading states before starting aggregated fetches
      dispatch({ type: "SET_LOADING", payload: {
        crossCutting: true,
        wordCount: true,
        checksum: true,
        complexityScore: true
      }});

      // Use setTimeout to ensure loading states are processed
      await new Promise(resolve => setTimeout(resolve, 0));

      // First fetch word count since complexity metrics depend on it
      const wordCount = await fetchAggregatedAnalysis('word_count', selectedAgency, undefined, true) as number;

      await fetchAggregatedAnalysis('checksum', selectedAgency, undefined, true);

      // Ensure cross-cutting data is refreshed with loading state
      await fetchCrossCuttingData(selectedAgency);

      // Then fetch complexity last which will use the word count data
      await fetchAggregatedAnalysis('complexity_score', selectedAgency, wordCount, true);
    } else {
      // Reset to individual agency data and fetch fresh data for just the main department
      dispatch({ type: "RESET_AGGREGATED_DATA" });
      dispatch({ type: "RESET_ANALYSIS_DATA" }); // Clear existing analysis data

      // Set all loading states before starting parallel fetches
      dispatch({ type: "SET_LOADING", payload: {
        crossCutting: true,
        wordCount: true,
        checksum: true,
        complexityScore: true
      }});

      // Use setTimeout to ensure the loading state update is processed before starting fetches
      await new Promise(resolve => setTimeout(resolve, 0));

      // Fetch individual agency data only (not aggregated)
      // Run most operations in parallel, then complexity score last
      const wordCountPromise = fetchAnalysis('word_count', selectedAgency, true);

      await Promise.all([
        fetchCrossCuttingData(selectedAgency, true),
        wordCountPromise,
        fetchAnalysis('checksum', selectedAgency, true)
      ]);

      const wordCountData = await wordCountPromise;

      // Fetch complexity score last (it may depend on word count data)
      await fetchAnalysis('complexity_score', selectedAgency, true, wordCountData?.wordCount);
    }
  }, [selectedAgency, agencies, fetchAggregatedAnalysis, fetchAnalysis, fetchCrossCuttingData]);

  // Function to handle agency selection from shared agencies list
  const handleSharedAgencySelect = useCallback(async (agencyId: number) => {
    dispatch({ type: "SET_SELECTED_AGENCY", payload: agencyId });
    dispatch({ type: "SET_INCLUDE_SUB_AGENCIES", payload: false }); // Reset aggregation toggle
    dispatch({ type: "RESET_AGGREGATED_DATA" }); // Reset aggregated data

    // Reset analysis data
    dispatch({ type: "RESET_ANALYSIS_DATA" });
    dispatch({ type: "RESET_CROSS_CUTTING_DATA" });

    // Set all loading states before starting parallel fetches
    dispatch({ type: "SET_LOADING", payload: {
      crossCutting: true,
      wordCount: true,
      checksum: true,
      complexityScore: true
    }});

    // Use setTimeout to ensure the loading state update is processed before starting fetches
    await new Promise(resolve => setTimeout(resolve, 0));

    // Fetch all data for the new agency in parallel
    // Run most operations in parallel, then complexity score last
    const wordCountPromise = fetchAnalysis('word_count', agencyId, true);

    await Promise.all([
      fetchCrossCuttingData(agencyId, true),
      wordCountPromise,
      fetchAnalysis('checksum', agencyId, true)
    ]);

    const wordCountData = await wordCountPromise;

    // Fetch complexity score last (it may depend on word count data)
    await fetchAnalysis('complexity_score', agencyId, true, wordCountData?.wordCount);

    // Safe window API usage
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [fetchCrossCuttingData, fetchAnalysis]);

  const handleAgencyChange = useCallback(async (agencyId: number | null) => {
    if (!agencyId) return;

    dispatch({ type: "SET_SELECTED_AGENCY", payload: agencyId });
    dispatch({ type: "RESET_AGGREGATED_DATA" }); // Reset aggregated data
    if (agencyId) {
      // Check if the newly selected agency has children
      const agency = agencies.find(a => a.id === agencyId);
      const hasChildren = !!(agency?.children && agency.children.length > 0);

      // Reset analysis data
      dispatch({ type: "RESET_ANALYSIS_DATA" });
      dispatch({ type: "RESET_AGGREGATED_DATA" });
      dispatch({ type: "RESET_CROSS_CUTTING_DATA" });

      if (hasChildren) {
        // For main departments: set checkbox to checked and fetch aggregated data first
        dispatch({ type: "SET_INCLUDE_SUB_AGENCIES", payload: true });

        // Set all loading states before starting aggregated fetches
        dispatch({ type: "SET_LOADING", payload: {
          crossCutting: true,
          wordCount: true,
          checksum: true,
          complexityScore: true
        }});

        // Use setTimeout to ensure loading states are processed
        await new Promise(resolve => setTimeout(resolve, 0));

        // Fetch aggregated data immediately without setTimeout to avoid race conditions
        try {
          // First fetch word count since complexity metrics depend on it
          const wordCount = await fetchAggregatedAnalysis('word_count', agencyId, undefined, true) as number;

          await fetchAggregatedAnalysis('checksum', agencyId, undefined, true);

          // Also fetch cross-cutting data (with await to ensure proper loading state)
          await fetchCrossCuttingData(agencyId);

          // Then fetch complexity last which will use the word count data
          await fetchAggregatedAnalysis('complexity_score', agencyId, wordCount, true);
        } catch {
          console.error('Error in aggregated data fetch');
        }
      } else {
        // For sub-agencies: set checkbox to unchecked and fetch individual data only
        dispatch({ type: "SET_INCLUDE_SUB_AGENCIES", payload: false });

        // Set loading states before Promise.all to show individual metric loading states
        dispatch({ type: "SET_LOADING", payload: {
          crossCutting: true,
          wordCount: true,
          checksum: true,
          complexityScore: true
        }});

        // Use setTimeout to ensure the loading state update is processed before starting fetches
        await new Promise(resolve => setTimeout(resolve, 0));

        // Fetch individual agency data in parallel to avoid waterfalls
        // Run most operations in parallel, then complexity score last
        const wordCountPromise = fetchAnalysis('word_count', agencyId, true);

        await Promise.all([
          fetchCrossCuttingData(agencyId, true),
          wordCountPromise,
          fetchAnalysis('checksum', agencyId, true)
        ]);

        const wordCountData = await wordCountPromise;

        // Fetch complexity score last (it may depend on word count data)
        await fetchAnalysis('complexity_score', agencyId, true, wordCountData?.wordCount);
      }
    }
  }, [agencies, fetchAggregatedAnalysis, fetchCrossCuttingData, fetchAnalysis]);

  return (
    <>
      <AgencySelector
        agencies={agencies}
        selectedAgency={selectedAgency}
        agenciesLoading={false}
        includeSubAgencies={includeSubAgencies}
        onAgencyChange={handleAgencyChange}
        onAggregationToggle={handleAggregationToggle}
      />

      <section aria-labelledby="metrics-heading" aria-live="polite" className="mb-12">
        <h2 id="metrics-heading" className="font-heading text-3xl font-semibold mb-8 text-foreground">
          Key Analysis Metrics
        </h2>
        <ErrorBoundary
          fallback={
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-card border border-border rounded-lg p-6">
                  <div className="text-center py-8">
                    <p className="text-destructive mb-2">Failed to load metric</p>
                    <button
                      onClick={() => {
                        if (typeof window !== 'undefined') {
                          window.location.reload();
                        }
                      }}
                      className="text-sm text-primary hover:underline"
                    >
                      Reload to try again
                    </button>
                  </div>
                </div>
              ))}
            </div>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8" role="region" aria-label="Key analysis metrics">
          <MetricCard
            title="Word Count"
            value={getDisplayData().wordCount?.toLocaleString() || 'N/A'}
            description={includeSubAgencies && selectedAgencyHasChildren() ?
              'Total regulatory text volume (including sub-agencies)' :
              'Total regulatory text volume'
            }
            tooltipContent={<WordCountTooltipContent />}
            loading={loading.wordCount}
            loadingText="Loading..."
            valueColor="text-chart-1"
            ariaLabel={`Total word count: ${getDisplayData().wordCount?.toLocaleString() || 'Not available'}`}
            additionalContent={(
              <dl className="space-y-2 text-sm text-muted-foreground">
                <div className="flex justify-between py-1 border-b border-border/30">
                  <dt className="font-medium">Sections:</dt>
                  <dd className="text-card-foreground">
                    {loading.wordCount || loading.complexityScore ? (
                      <span className="text-gray-400">Loading...</span>
                    ) : (
                      getDisplayData().metrics?.totalSections || 'N/A'
                    )}
                  </dd>
                </div>
                <div className="flex justify-between py-1 border-b border-border/30">
                  <dt className="font-medium">Avg Words/Section:</dt>
                  <dd className="text-card-foreground">
                    {loading.wordCount || loading.complexityScore ? (
                      <span className="text-gray-400">Loading...</span>
                    ) : (
                      (() => {
                        const avgWords = getDisplayData().metrics?.avgWordsPerSection;
                        return avgWords && avgWords > 0 ? avgWords.toFixed(1) : 'N/A';
                      })()
                    )}
                  </dd>
                </div>
                <div className="flex justify-between py-1 pt-2">
                  <dt className="font-medium">Time to read:</dt>
                  <dd className="text-card-foreground">
                    {loading.wordCount ? (
                      <span className="text-gray-400">Loading...</span>
                    ) : (
                      getDisplayData().wordCount 
                        ? calculateTimeToRead(getDisplayData().wordCount)
                        : 'N/A'
                    )}
                  </dd>
                </div>
              </dl>
            )}
          />

          <MetricCard
            title="Document Checksum"
            value={
              <p className="text-sm font-mono break-all text-muted-foreground bg-muted p-3 rounded border">
                {getDisplayData().checksum || 'N/A'}
              </p>
            }
            description={includeSubAgencies && selectedAgencyHasChildren() ?
              'Verification hash (parent agency)' :
              'Verification hash'
            }
            tooltipContent={<ChecksumTooltipContent />}
            loading={loading.checksum}
            loadingText="Calculating checksum..."
            valueColor="text-chart-2"
            ariaLabel={`Document checksum: ${getDisplayData().checksum || 'Not available'}`}
          />

          <MetricCard
            title="Complexity Score"
            value={getDisplayData().relativeComplexityScore ? `${getDisplayData().relativeComplexityScore}/100` : 'N/A'}
            description={
              <div>
                <p className="text-sm text-muted-foreground mb-2">
                  {includeSubAgencies && selectedAgencyHasChildren() ?
                    'Relative to most complex department (including sub-agencies)' :
                    'Relative to most complex agency'
                  }
                </p>
                {getDisplayData().complexityScore && (
                  <p className="text-xs text-muted-foreground opacity-75">
                    (Raw score: {getDisplayData().complexityScore?.toLocaleString()})
                  </p>
                )}
              </div>
            }
            tooltipContent={<ComplexityTooltipContent />}
            loading={loading.complexityScore}
            loadingText="Calculating..."
            valueColor={
              !getDisplayData().relativeComplexityScore ? 'text-muted-foreground' :
              (getDisplayData().relativeComplexityScore || 0) < 25 ? 'text-green-700 dark:text-green-400' :
              (getDisplayData().relativeComplexityScore || 0) <= 60 ? 'text-orange-700 dark:text-orange-400' :
              'text-red-700 dark:text-red-400'
            }
            ariaLabel={`Complexity score: ${getDisplayData().relativeComplexityScore || 'Not available'} out of 100`}
            additionalContent={(() => {
              const displayData = getDisplayData();
              if (
                displayData.volumeWeight === undefined ||
                displayData.crossReferenceWeight === undefined ||
                displayData.technicalWeight === undefined
              ) {
                return null;
              }

              return (
                <ComplexityRadarChart
                  volumeWeight={displayData.volumeWeight}
                  crossReferenceWeight={displayData.crossReferenceWeight}
                  technicalWeight={displayData.technicalWeight}
                  avgSectionLengthWeight={displayData.avgSectionLengthWeight}
                />
              );
            })()}
          />
          </div>
        </ErrorBoundary>
      </section>

      {/* Cross-Cutting Analysis Section */}
      <Suspense fallback={
        <section className="space-y-6">
          <div className="h-8 bg-muted rounded-md animate-pulse max-w-sm"></div>
          <div className="bg-card border border-border rounded-lg p-6">
            <LoadingSpinner
              text="Loading cross-cutting analysis..."
              className="text-center py-8"
              showSpinner={true}
            />
          </div>
        </section>
      }>
        <CrossCuttingAnalysis
          data={crossCuttingData}
          loading={loading.crossCutting}
          severity={crossCuttingSeverity}
          onAgencySelect={handleSharedAgencySelect}
        />
      </Suspense>
    </>
  );
}
