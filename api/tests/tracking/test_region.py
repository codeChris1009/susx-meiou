import pytest

from meiou.features.tracking.region import EEA, recordable


def test_the_list_is_the_27_eu_states_the_three_others_and_eu_territory_with_its_own_code() -> None:
    assert len(EEA) == 27 + 3 + 7


@pytest.mark.parametrize("country", ["DE", "FR", "IE", "IS", "LI", "NO", "RE", "AX"])
def test_a_visit_from_the_eea_is_not_recorded(country: str) -> None:
    assert not recordable(country)


@pytest.mark.parametrize("country", [None, "XX", "T1"])
def test_a_visit_from_an_unknown_place_is_not_recorded(country: str | None) -> None:
    assert not recordable(country)


@pytest.mark.parametrize("country", ["TW", "US", "GB", "CH", "JP"])
def test_a_visit_from_elsewhere_is_recorded(country: str) -> None:
    assert recordable(country)
