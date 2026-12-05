import math
from typing import Any

try:
    from scipy import stats as scipy_stats
except Exception:
    scipy_stats = None


def _norm_cdf(x: float) -> float:
    return 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))


def _norm_ppf(p: float) -> float:
    if scipy_stats is not None:
        return float(scipy_stats.norm.ppf(p))
    # Peter John Acklam rational approximation fallback
    a = [
        -3.969683028665376e01,
        2.209460984245205e02,
        -2.759285104469687e02,
        1.383577518672690e02,
        -3.066479806614716e01,
        2.506628277459239e00,
    ]
    b = [
        -5.447609879822406e01,
        1.615858368580409e02,
        -1.556989798598866e02,
        6.680131188771972e01,
        -1.328068155288572e01,
    ]
    c = [
        -7.784894002430293e-03,
        -3.223964580411365e-01,
        -2.400758277161838e00,
        -2.549732539343734e00,
        4.374664141464968e00,
        2.938163982698783e00,
    ]
    d = [
        7.784695709041462e-03,
        3.224671290700398e-01,
        2.445134137142996e00,
        3.754408661907416e00,
    ]
    plow = 0.02425
    phigh = 1 - plow
    if p < plow:
        q = math.sqrt(-2 * math.log(p))
        return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / (
            (((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1
        )
    if p <= phigh:
        q = p - 0.5
        r = q * q
        return (
            (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5])
            * q
            / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
        )
    q = math.sqrt(-2 * math.log(1 - p))
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / (
        (((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1
    )


def two_proportion_z_test(
    control_n: int,
    control_conv: int,
    treatment_n: int,
    treatment_conv: int,
    alpha: float = 0.05,
) -> dict[str, Any]:
    p1 = control_conv / max(control_n, 1)
    p2 = treatment_conv / max(treatment_n, 1)
    diff = p2 - p1
    rel_lift = ((p2 - p1) / p1 * 100.0) if p1 > 0 else 0.0

    pooled = (control_conv + treatment_conv) / max(control_n + treatment_n, 1)
    se_pooled = math.sqrt(max(pooled * (1.0 - pooled) * (1.0 / control_n + 1.0 / treatment_n), 1e-12))
    z_stat = diff / se_pooled
    p_value = 2.0 * (1.0 - _norm_cdf(abs(z_stat)))

    se_unpooled = math.sqrt(
        max((p1 * (1.0 - p1)) / control_n + (p2 * (1.0 - p2)) / treatment_n, 1e-12)
    )
    z_crit = _norm_ppf(1.0 - alpha / 2.0)
    ci_low = diff - z_crit * se_unpooled
    ci_high = diff + z_crit * se_unpooled

    # Observed statistical power
    non_centrality = abs(diff) / se_unpooled
    achieved_power = 1.0 - _norm_cdf(z_crit - non_centrality) + _norm_cdf(-z_crit - non_centrality)

    return {
        "test_type": "Two-Proportion Z-Test (Two-Tailed)",
        "control_value": round(p1 * 100.0, 2),
        "treatment_value": round(p2 * 100.0, 2),
        "absolute_diff": round(diff * 100.0, 2),
        "relative_lift_pct": round(rel_lift, 2),
        "z_or_t_statistic": round(z_stat, 3),
        "p_value": round(p_value, 6),
        "confidence_interval_95": [round(ci_low * 100.0, 2), round(ci_high * 100.0, 2)],
        "alpha": alpha,
        "confidence_level_pct": round((1.0 - alpha) * 100.0, 1),
        "achieved_power_pct": round(min(max(achieved_power, 0.0), 1.0) * 100.0, 1),
        "is_statistically_significant": p_value < alpha,
        "verdict": (
            "Statistically Significant Positive Lift"
            if p_value < alpha and diff > 0
            else (
                "Statistically Significant Regression"
                if p_value < alpha and diff < 0
                else "Inconclusive (No Significant Difference)"
            )
        ),
    }


def welch_t_test_summary(
    control_n: int,
    control_mean: float,
    control_std: float,
    treatment_n: int,
    treatment_mean: float,
    treatment_std: float,
    alpha: float = 0.05,
) -> dict[str, Any]:
    diff = treatment_mean - control_mean
    rel_lift = (diff / control_mean * 100.0) if control_mean != 0 else 0.0

    var1 = (control_std**2) / max(control_n, 1)
    var2 = (treatment_std**2) / max(treatment_n, 1)
    se = math.sqrt(max(var1 + var2, 1e-12))
    t_stat = diff / se

    # Welch-Satterthwaite degrees of freedom
    df_num = (var1 + var2) ** 2
    df_den = ((var1**2) / max(control_n - 1, 1)) + ((var2**2) / max(treatment_n - 1, 1))
    df = df_num / max(df_den, 1e-12)

    if scipy_stats is not None:
        p_value = float(2.0 * (1.0 - scipy_stats.t.cdf(abs(t_stat), df)))
        t_crit = float(scipy_stats.t.ppf(1.0 - alpha / 2.0, df))
    else:
        p_value = 2.0 * (1.0 - _norm_cdf(abs(t_stat)))
        t_crit = _norm_ppf(1.0 - alpha / 2.0)

    ci_low = diff - t_crit * se
    ci_high = diff + t_crit * se

    z_crit = _norm_ppf(1.0 - alpha / 2.0)
    achieved_power = 1.0 - _norm_cdf(z_crit - abs(diff) / se)

    return {
        "test_type": "Welch's Two-Sample t-Test (Two-Tailed)",
        "control_value": round(control_mean, 2),
        "treatment_value": round(treatment_mean, 2),
        "absolute_diff": round(diff, 2),
        "relative_lift_pct": round(rel_lift, 2),
        "z_or_t_statistic": round(t_stat, 3),
        "degrees_of_freedom": round(df, 1),
        "p_value": round(p_value, 6),
        "confidence_interval_95": [round(ci_low, 2), round(ci_high, 2)],
        "alpha": alpha,
        "confidence_level_pct": round((1.0 - alpha) * 100.0, 1),
        "achieved_power_pct": round(min(max(achieved_power, 0.0), 1.0) * 100.0, 1),
        "is_statistically_significant": p_value < alpha,
        "verdict": (
            "Statistically Significant Positive Lift"
            if p_value < alpha and diff > 0
            else (
                "Statistically Significant Regression"
                if p_value < alpha and diff < 0
                else "Inconclusive (No Significant Difference)"
            )
        ),
    }


def calculate_required_sample_size(
    baseline_rate: float,
    mde_relative: float,
    alpha: float = 0.05,
    power: float = 0.80,
    daily_traffic: int = 2500,
) -> dict[str, Any]:
    p1 = baseline_rate
    p2 = min(max(baseline_rate * (1.0 + mde_relative), 0.0001), 0.9999)
    p_bar = (p1 + p2) / 2.0
    z_alpha = _norm_ppf(1.0 - alpha / 2.0)
    z_beta = _norm_ppf(power)

    numerator = (
        z_alpha * math.sqrt(2.0 * p_bar * (1.0 - p_bar))
        + z_beta * math.sqrt(p1 * (1.0 - p1) + p2 * (1.0 - p2))
    ) ** 2
    denom = max((p2 - p1) ** 2, 1e-12)
    per_variant = int(math.ceil(numerator / denom))
    total_required = per_variant * 2
    estimated_days = max(1, int(math.ceil(total_required / max(daily_traffic, 1))))

    return {
        "baseline_rate_pct": round(p1 * 100.0, 2),
        "target_rate_pct": round(p2 * 100.0, 2),
        "mde_relative_pct": round(mde_relative * 100.0, 2),
        "mde_absolute_pp": round((p2 - p1) * 100.0, 2),
        "alpha": alpha,
        "power_pct": round(power * 100.0, 1),
        "sample_size_per_variant": per_variant,
        "total_sample_size": total_required,
        "estimated_duration_days": estimated_days,
        "daily_traffic_assumption": daily_traffic,
    }
