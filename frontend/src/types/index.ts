export type UserRole = "customer" | "operator" | "admin";

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  phone?: string | null;
  vehicle_number?: string | null;
  vehicle_type: string;
  preferred_amenities: string[];
  home_lat?: number | null;
  home_lng?: number | null;
  created_at: string;
}

export interface DemoAccount {
  role: UserRole;
  name: string;
  email: string;
  password: string;
  badge: string;
  description: string;
}

export interface ParkingSlot {
  id: number;
  facility_id: number;
  slot_code: string;
  floor: string;
  zone_label: string;
  slot_type: "standard" | "ev" | "compact" | "accessible" | "vip";
  status: "available" | "occupied" | "reserved" | "maintenance";
  price_multiplier: number;
  updated_at: string;
}

export interface FacilitySummary {
  id: number;
  slug: string;
  name: string;
  city: string;
  zone: string;
  address: string;
  facility_type: string;
  latitude: number;
  longitude: number;
  description: string;
  image_url: string;
  gallery_urls: string[];
  amenities: string[];
  base_hourly_rate: number;
  current_hourly_rate: number;
  min_hourly_rate: number;
  max_hourly_rate: number;
  dynamic_pricing_enabled: boolean;
  rating: number;
  review_count: number;
  operating_hours: string;
  total_slots: number;
  available_slots: number;
  occupied_slots: number;
  reserved_slots: number;
  maintenance_slots: number;
  occupancy_rate: number;
  distance_km?: number | null;
  demand_level: "Low" | "Moderate" | "High" | "Peak Surge" | string;
  predicted_next_hour_occupancy: number;
  ai_match_score?: number | null;
  ai_reason?: string | null;
  is_synthetic: boolean;
  availability_disclaimer: string;
}

export interface FacilityDetail extends FacilitySummary {
  slots: ParkingSlot[];
}

export interface Booking {
  id: number;
  booking_code: string;
  user_id: number;
  facility_id: number;
  facility_name: string;
  facility_zone: string;
  facility_address: string;
  facility_image: string;
  slot_id?: number | null;
  slot_code?: string | null;
  slot_floor?: string | null;
  slot_type?: string | null;
  vehicle_number: string;
  vehicle_type: string;
  start_time: string;
  end_time: string;
  duration_hours: number;
  hourly_rate_applied: number;
  subtotal_amount: number;
  platform_fee: number;
  discount_amount: number;
  total_amount: number;
  status: "pending" | "confirmed" | "active" | "completed" | "cancelled";
  payment_status: "pending" | "paid" | "refunded";
  payment_method?: string | null;
  transaction_ref?: string | null;
  qr_payload: string;
  cancellation_reason?: string | null;
  is_repeat_booking: boolean;
  created_at: string;
  cancelled_at?: string | null;
}

export interface DemandForecastPoint {
  hour_offset: number;
  timestamp: string;
  local_hour: number;
  hour_label: string;
  day_label: string;
  predicted_occupancy_pct: number;
  confidence_low_pct: number;
  confidence_high_pct: number;
  predicted_occupied_slots: number;
  predicted_available_slots: number;
  demand_level: string;
  is_peak: boolean;
}

export interface DemandForecastResponse {
  facility_id: number;
  facility_name: string;
  facility_type: string;
  total_slots: number;
  current_simulated_occupancy_pct: number;
  avg_next_3h_occupancy_pct: number;
  avg_24h_occupancy_pct: number;
  peak_occupancy_pct: number;
  peak_hour_label: string;
  best_off_peak_label: string;
  peak_windows: { window: string; peak_occupancy_pct: number; severity: string }[];
  forecast: DemandForecastPoint[];
  model_metadata: { method: string; data_notice: string };
}

export interface AiRecommendationItem {
  facility_id: number;
  name: string;
  zone: string;
  city: string;
  facility_type: string;
  image_url: string;
  current_hourly_rate: number;
  available_slots: number;
  total_slots: number;
  occupancy_rate: number;
  predicted_next_hour_occupancy: number;
  demand_level: string;
  distance_km: number;
  rating: number;
  amenities: string[];
  ai_match_score: number;
  explainable_reason: string;
  score_breakdown: {
    availability: number;
    price_value: number;
    proximity: number;
    personalization: number;
  };
  peak_hour_label: string;
  availability_disclaimer: string;
}

export interface PricingRecommendation {
  facility_id: number;
  facility_name: string;
  zone: string;
  facility_type: string;
  total_slots: number;
  base_hourly_rate: number;
  current_hourly_rate: number;
  recommended_hourly_rate: number;
  min_hourly_rate: number;
  max_hourly_rate: number;
  dynamic_pricing_enabled: boolean;
  price_delta_inr: number;
  price_delta_pct: number;
  current_occupancy_pct: number;
  forecast_3h_occupancy_pct: number;
  peak_occupancy_pct: number;
  peak_hour_label: string;
  strategy_tag: string;
  urgency: string;
  projected_revenue_lift_pct: number;
  projected_daily_gain_inr: number;
  projected_occupancy_change_pp: number;
  confidence_score: number;
  explanation: string;
  explainable_factors: { factor: string; signal: string; impact: string }[];
  is_actionable: boolean;
}

export interface OperatorOverview {
  disclaimer: string;
  summary: {
    total_facilities: number;
    total_slots: number;
    available_slots: number;
    occupied_slots: number;
    reserved_slots: number;
    maintenance_slots: number;
    occupancy_rate_pct: number;
    active_bookings: number;
    revenue_24h: number;
    revenue_30d: number;
    bookings_30d: number;
    avg_rev_per_slot_30d: number;
  };
  locations: {
    facility_id: number;
    name: string;
    city: string;
    zone: string;
    facility_type: string;
    total_slots: number;
    available_slots: number;
    occupied_slots: number;
    reserved_slots: number;
    maintenance_slots: number;
    occupancy_pct: number;
    demand_level: string;
    base_hourly_rate: number;
    current_hourly_rate: number;
    dynamic_pricing_enabled: boolean;
    bookings_30d: number;
    revenue_30d: number;
    revenue_per_slot: number;
    peak_hour_label: string;
    peak_occupancy_pct: number;
  }[];
}

export interface AdminAnalyticsPayload {
  window_days: number;
  synthetic_data_notice: string;
  kpis: {
    total_users: number;
    customer_users: number;
    total_bookings: number;
    completed_bookings: number;
    gross_booking_value: number;
    average_booking_value: number;
    revenue_per_slot: number;
    overall_conversion_rate_pct: number;
    cancellation_rate_pct: number;
    repeat_booking_rate_pct: number;
    current_occupancy_rate_pct: number;
    dau: number;
    avg_dau: number;
    wau: number;
    stickiness_pct: number;
    total_slots: number;
    total_facilities: number;
  };
  funnel: {
    stage_key: string;
    label: string;
    unique_sessions: number;
    total_events: number;
    step_conversion_pct: number;
    overall_conversion_pct: number;
    drop_off_pct: number;
  }[];
  dau_wau_series: {
    date: string;
    label: string;
    dau: number;
    wau: number;
    stickiness_pct: number;
  }[];
  retention_cohorts: {
    cohort_label: string;
    cohort_size: number;
    weeks: (number | null)[];
  }[];
  revenue_trend: {
    date: string;
    label: string;
    revenue: number;
    bookings: number;
    cancellations: number;
    abv: number;
  }[];
  event_breakdown: { event_name: string; count: number }[];
  location_performance: {
    facility_id: number;
    name: string;
    city: string;
    zone: string;
    facility_type: string;
    total_slots: number;
    current_rate: number;
    base_rate: number;
    bookings: number;
    cancellations: number;
    cancellation_rate_pct: number;
    repeat_rate_pct: number;
    gbv: number;
    abv: number;
    revenue_per_slot: number;
    avg_occupancy_pct: number;
  }[];
}

export interface ExperimentItem {
  id: number;
  key: string;
  name: string;
  status: string;
  hypothesis: string;
  control: {
    name: string;
    description: string;
    sample_size: number;
    conversions?: number | null;
    mean: number;
    std?: number | null;
  };
  treatment: {
    name: string;
    description: string;
    sample_size: number;
    conversions?: number | null;
    mean: number;
    std?: number | null;
  };
  primary_metric: {
    name: string;
    type: "proportion" | "continuous";
    unit: string;
  };
  secondary_metrics: {
    name: string;
    control: string;
    treatment: string;
    lift: string;
    p_value: number;
    status: string;
  }[];
  sample_size_assumptions: Record<string, string | number>;
  traffic_split_treatment: number;
  duration_days: number;
  daily_trend: { day: string; control: number; treatment: number }[];
  guardrail_metrics: { metric: string; threshold: string; observed: string; passed: boolean }[];
  statistics: {
    test_type: string;
    control_value: number;
    treatment_value: number;
    absolute_diff: number;
    relative_lift_pct: number;
    z_or_t_statistic: number;
    p_value: number;
    confidence_interval_95: [number, number];
    alpha: number;
    confidence_level_pct: number;
    achieved_power_pct: number;
    is_statistically_significant: boolean;
    verdict: string;
  };
  product_decision: string;
  is_simulated: boolean;
  simulation_disclaimer: string;
}
