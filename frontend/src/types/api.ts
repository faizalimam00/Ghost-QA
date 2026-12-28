export interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  auth_provider?: 'google' | 'password';
  created_at: string;
}

export interface ViewportConfig {
  name: string;
  width: number;
  height: number;
  is_mobile: boolean;
}

export interface AuthProfile {
  enabled: boolean;
  login_url: string;
  has_credentials: boolean;
  username_hint: string;
  username_selector: string;
  password_selector: string;
  submit_selector: string;
  success_indicator: string;
  allowed_paths: string[];
  session_ttl_minutes: number;
  last_status: string;
  last_verified_at: string | null;
}

export interface Project {
  id: string;
  name: string;
  base_url: string;
  description: string;
  default_devices: ViewportConfig[];
  custom_viewports: ViewportConfig[];
  excluded_paths: string[];
  ignored_regions: Array<{ x: number; y: number; width: number; height: number; label: string }>;
  auth_profile: AuthProfile | null;
  latest_scan: {
    id: string;
    status: string;
    mode: string;
    quality_score: number | null;
    issues_count: number;
    created_at: string;
  } | null;
  created_at: string;
  updated_at: string;
}

export interface ScanSummary {
  id: string;
  project_id: string;
  baseline_scan_id: string | null;
  target_url: string;
  mode: 'quick' | 'deep' | 'journey';
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  authenticated_mode: boolean;
  journey_prompt: string;
  quality_score: number | null;
  pages_discovered: number;
  pages_tested: number;
  checks_completed: number;
  issues_count: number;
  critical_count: number;
  ai_tokens_used: number;
  error_message: string;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface ScanPageItem {
  id: string;
  url: string;
  title: string;
  status_code: number | null;
  load_time_ms: number | null;
  depth: number;
  discovery_source: string;
  tested_devices: string[];
  console_errors: Array<Record<string, unknown>>;
  page_errors: Array<Record<string, unknown>>;
  failed_requests: Array<Record<string, unknown>>;
  internal_links: Array<{ url: string; text: string; source: string }>;
  performance: Record<string, unknown>;
  dom_summary: Record<string, unknown>;
}

export interface ScreenshotItem {
  id: string;
  page_id: string;
  device_name: string;
  viewport_width: number;
  viewport_height: number;
  image_url: string;
  image_width: number;
  image_height: number;
  created_at: string;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
  norm_x: number;
  norm_y: number;
  norm_w: number;
  norm_h: number;
}

export interface IssueItem {
  id: string;
  scan_id: string;
  page_id: string | null;
  screenshot_id: string | null;
  fingerprint: string;
  title: string;
  category: 'layout' | 'responsive' | 'visual' | 'functional' | 'accessibility' | 'performance';
  severity: 'critical' | 'high' | 'medium' | 'low';
  confidence: 'confirmed' | 'suspected';
  detection_source: 'deterministic' | 'ai' | 'axe-core';
  status: 'open' | 'fixed' | 'false_positive' | 'accepted_risk' | 'ignored';
  page_url: string;
  device_name: string;
  viewport_width: number;
  viewport_height: number;
  selector: string;
  explanation: string;
  why_it_matters: string;
  expected_behavior: string;
  observed_behavior: string;
  reproduction_steps: string[];
  evidence: Record<string, unknown>;
  bounding_box: BoundingBox | null;
  suggested_fix: string;
  ai_fix_prompt: string;
  created_at: string;
}

export interface ScanEventItem {
  seq: number;
  event_type: string;
  message: string;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface ScanDetail extends ScanSummary {
  devices: ViewportConfig[];
  config: Record<string, unknown>;
  score_breakdown: {
    starting_score?: number;
    final_score?: number;
    total_deduction?: number;
    severity_counts?: Record<string, number>;
    severity_penalties?: Record<string, number>;
    category_counts?: Record<string, number>;
    methodology?: string;
  };
  summary: {
    domain?: Array<{type:string;status:string;records:string[]}>|null;
    http_outcomes?: Array<{url:string;status:number|null;finalUrl:string|null;redirects:number}>;
    site_map_edges?: Array<{ from: string; to: string; source: string }>;
    ai_executive_summary?: string;
    ai_top_priorities?: string[];
    ai_root_cause_clusters?: Array<{
      cluster_title: string;
      root_cause: string;
      recommended_strategy: string;
      affected_count: number;
    }>;
    ai_model?: string;
    ai_vision_used?: boolean;
    duration_seconds?: number;
    timed_out?: boolean;
  };
  performance_summary: {
    measurement_type?: string;
    avg_ttfb_ms?: number | null;
    avg_load_ms?: number | null;
    max_cls?: number;
    pages?: Array<Record<string, unknown>>;
  };
  limitations: string[];
  journey_plan: Array<{ step_number: number; action: string; target_hint: string; description: string }>;
  journey_results: Array<{ step_number: number; device: string; action: string; description: string; status: string; detail: string }>;
  pages: ScanPageItem[];
  screenshots: ScreenshotItem[];
  issues: IssueItem[];
  events: ScanEventItem[];
}

export interface AIProviderItem {
  id: string;
  name: string;
  provider_type: 'openai' | 'openrouter' | 'deepseek' | 'gemini' | 'ollama' | 'openai_compatible';
  base_url: string;
  key_hint: string;
  has_api_key: boolean;
  model_id: string;
  vision_model_id: string;
  temperature: number;
  max_tokens: number;
  timeout_seconds: number;
  max_retries: number;
  supports_vision: boolean;
  supports_structured_output: boolean;
  is_default: boolean;
  scan_token_limit: number;
  tokens_used_total: number;
  last_status: string;
  last_tested_at: string | null;
  last_error: string;
  created_at: string;
}

export interface RegressionComparison {
  baseline_scan_id: string;
  current_scan_id: string;
  score_delta: number;
  baseline_score: number;
  current_score: number;
  console_error_delta: number;
  resolved_count: number;
  persistent_count: number;
  introduced_count: number;
  resolved_issues: IssueItem[];
  persistent_issues: IssueItem[];
  introduced_issues: IssueItem[];
  device_regressions: Record<string, number>;
  screenshot_diffs: Array<{
    page_path: string;
    device_name: string;
    baseline_screenshot_id: string;
    current_screenshot_id: string;
    baseline_url: string;
    current_url: string;
    available: boolean;
    diff_percent: number;
    changed: boolean;
  }>;
}
