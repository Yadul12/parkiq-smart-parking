from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import require_roles
from app.database import get_db
from app.models import Experiment, User
from app.schemas import ExperimentStatCheckRequest, SampleSizeCalcRequest
from app.services.stats import (
    calculate_required_sample_size,
    two_proportion_z_test,
    welch_t_test_summary,
)

router = APIRouter(prefix="/api/experiments", tags=["A/B Experimentation"])


def _enrich_experiment(exp: Experiment) -> dict:
    if exp.primary_metric_type == "proportion" and exp.control_conversions is not None and exp.treatment_conversions is not None:
        stats = two_proportion_z_test(
            control_n=exp.control_sample_size,
            control_conv=exp.control_conversions,
            treatment_n=exp.treatment_sample_size,
            treatment_conv=exp.treatment_conversions,
            alpha=float((exp.sample_size_assumptions or {}).get("alpha", 0.05)),
        )
    else:
        stats = welch_t_test_summary(
            control_n=exp.control_sample_size,
            control_mean=exp.control_mean,
            control_std=exp.control_std or (exp.control_mean * 0.35),
            treatment_n=exp.treatment_sample_size,
            treatment_mean=exp.treatment_mean,
            treatment_std=exp.treatment_std or (exp.treatment_mean * 0.35),
            alpha=float((exp.sample_size_assumptions or {}).get("alpha", 0.05)),
        )

    return {
        "id": exp.id,
        "key": exp.key,
        "name": exp.name,
        "status": exp.status,
        "hypothesis": exp.hypothesis,
        "control": {
            "name": exp.control_name,
            "description": exp.control_description,
            "sample_size": exp.control_sample_size,
            "conversions": exp.control_conversions,
            "mean": exp.control_mean,
            "std": exp.control_std,
        },
        "treatment": {
            "name": exp.treatment_name,
            "description": exp.treatment_description,
            "sample_size": exp.treatment_sample_size,
            "conversions": exp.treatment_conversions,
            "mean": exp.treatment_mean,
            "std": exp.treatment_std,
        },
        "primary_metric": {
            "name": exp.primary_metric_name,
            "type": exp.primary_metric_type,
            "unit": exp.primary_metric_unit,
        },
        "secondary_metrics": exp.secondary_metrics or [],
        "sample_size_assumptions": exp.sample_size_assumptions or {},
        "traffic_split_treatment": exp.traffic_split_treatment,
        "duration_days": exp.duration_days,
        "daily_trend": exp.daily_trend or [],
        "guardrail_metrics": exp.guardrail_metrics or [],
        "statistics": stats,
        "product_decision": exp.product_decision,
        "is_simulated": exp.is_simulated,
        "simulation_disclaimer": "Simulated experiment dataset generated for statistical modeling and product decision demonstration.",
    }


@router.get("")
def list_experiments(
    current_user: User = Depends(require_roles("admin", "operator")),
    db: Session = Depends(get_db),
):
    exps = db.execute(select(Experiment).order_by(Experiment.id)).scalars().all()
    enriched = [_enrich_experiment(e) for e in exps]
    return {
        "disclaimer": "All A/B experiment results shown below use clearly labeled simulated experimental data analyzed with live frequentist statistical tests.",
        "experiments": enriched,
    }


@router.get("/{exp_key}")
def get_experiment(
    exp_key: str,
    current_user: User = Depends(require_roles("admin", "operator")),
    db: Session = Depends(get_db),
):
    exp = db.scalar(select(Experiment).where(Experiment.key == exp_key))
    if not exp:
        raise HTTPException(status_code=404, detail="Experiment not found.")
    return _enrich_experiment(exp)


@router.post("/calculator/sample-size")
def sample_size_calculator(payload: SampleSizeCalcRequest):
    return calculate_required_sample_size(
        baseline_rate=payload.baseline_rate,
        mde_relative=payload.mde_relative,
        alpha=payload.alpha,
        power=payload.power,
        daily_traffic=payload.daily_traffic,
    )


@router.post("/calculator/significance")
def significance_calculator(payload: ExperimentStatCheckRequest):
    if payload.control_conversions > payload.control_n or payload.treatment_conversions > payload.treatment_n:
        raise HTTPException(status_code=400, detail="Conversions cannot exceed sample size.")
    return two_proportion_z_test(
        control_n=payload.control_n,
        control_conv=payload.control_conversions,
        treatment_n=payload.treatment_n,
        treatment_conv=payload.treatment_conversions,
        alpha=payload.alpha,
    )
