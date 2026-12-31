from dataclasses import dataclass


@dataclass(frozen=True)
class Rights:
    manual: bool = False
    background: bool = False
    storage: bool = False
    local_ai: bool = False
    external_ai: bool = False
    export: bool = False


J = "Jobicy"
H = "Himalayas"
F = "Freelancehunt"
OWN = "Личное"
RULES = {
    J: Rights(True, True, True, True),
    H: Rights(True, True, True),
    F: Rights(True),
    OWN: Rights(storage=True, local_ai=True, export=True),
}
LOCAL = frozenset(src for src, r in RULES.items() if r.local_ai)


def rights(source):
    return RULES.get(source, Rights())


def freelancer_allowed():
    # Owner records the reference of an actual written approval outside the browser.
    import os
    import re
    ref=os.getenv("NEXUS_FREELANCER_APPROVAL","").strip()
    token=os.getenv("NEXUS_FREELANCER_TOKEN","").strip()
    return bool(re.fullmatch(r"[A-Za-z0-9_#./:-]{5,160}",ref) and any(c.isdigit() for c in ref) and token)
