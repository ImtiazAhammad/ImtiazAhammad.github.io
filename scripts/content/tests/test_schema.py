import copy

import pytest
from pydantic import ValidationError

from schema import validate


def test_committed_site_json_is_valid_and_already_normalised(site):
    assert validate(site) == site


def test_unknown_keys_are_dropped(site):
    data = copy.deepcopy(site)
    data["hero"]["legacy"] = "x"
    data["extra"] = 1
    out = validate(data)
    assert "legacy" not in out["hero"] and "extra" not in out


@pytest.mark.parametrize(
    "mutate",
    [
        lambda d: d["hero"].pop("titleMain"),
        lambda d: d["experiences"][0].update(tagColor="red"),
        lambda d: d["projects"][0].update(tags="not a list"),
        lambda d: d["stats"][0].update(value="many"),
        lambda d: d.pop("skillGroups"),
    ],
)
def test_invalid_content_is_rejected(site, mutate):
    data = copy.deepcopy(site)
    mutate(data)
    with pytest.raises(ValidationError):
        validate(data)


def test_whole_number_stats_stay_integers(site):
    data = copy.deepcopy(site)
    data["stats"][0]["value"] = 2.0
    data["stats"][1]["value"] = 2.5
    out = validate(data)
    assert out["stats"][0]["value"] == 2 and isinstance(out["stats"][0]["value"], int)
    assert out["stats"][1]["value"] == 2.5
