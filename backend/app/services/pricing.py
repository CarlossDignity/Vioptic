from decimal import Decimal, ROUND_CEILING, ROUND_HALF_UP

from app.models.enums import RoundingRule


def round_money(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def apply_rounding_rule(amount: Decimal, rule: RoundingRule) -> Decimal:
    """Apply brand-level retail price rounding rule (5 TL / 10 TL)."""
    if amount <= Decimal("0"):
        return Decimal("0.00")

    if rule == RoundingRule.NONE:
        return round_money(amount)

    step_map = {
        RoundingRule.NEAREST_5: (Decimal("5"), ROUND_HALF_UP),
        RoundingRule.NEAREST_10: (Decimal("10"), ROUND_HALF_UP),
        RoundingRule.CEIL_5: (Decimal("5"), ROUND_CEILING),
        RoundingRule.CEIL_10: (Decimal("10"), ROUND_CEILING),
    }
    step, mode = step_map.get(rule, (Decimal("1"), ROUND_HALF_UP))
    units = (amount / step).to_integral_value(rounding=mode)
    return round_money(units * step)


def calculate_suggested_sale_price(
    net_cost_price: Decimal,
    profit_margin_percent: Decimal,
    rounding_rule: RoundingRule = RoundingRule.NONE,
) -> Decimal:
    """Calculate retail sale price from VAT-included net cost and brand margin."""
    if net_cost_price <= Decimal("0"):
        return Decimal("0.00")
    multiplier = Decimal("1") + (profit_margin_percent / Decimal("100"))
    raw_price = net_cost_price * multiplier
    return apply_rounding_rule(raw_price, rounding_rule)


def calculate_net_unit_cost(
    unit_price_excl_vat: Decimal,
    quantity: int,
    discount_amount: Decimal,
    vat_rate: Decimal,
    vat_amount: Decimal | None = None,
) -> Decimal:
    """
    Calculate VAT-included, discount-deducted unit net cost price.
    If exact `vat_amount` is present on the invoice line, uses it directly;
    otherwise computes `(line_after_discount) * (1 + vat_rate/100)`.
    """
    qty = Decimal(max(quantity, 1))
    gross_line = unit_price_excl_vat * qty
    net_excl_vat = max(gross_line - discount_amount, Decimal("0.00"))
    if vat_amount is not None and vat_amount >= Decimal("0"):
        total_incl_vat = net_excl_vat + vat_amount
    else:
        total_incl_vat = net_excl_vat * (Decimal("1") + (vat_rate / Decimal("100")))
    return round_money(total_incl_vat / qty)
