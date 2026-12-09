from types import SimpleNamespace

import pytest

from meiou.kernel.edge import Edge, from_cf, readable


def garbled(text: str) -> str:
    """`text` as Cloudflare's edge passes some names on: its UTF-8 bytes read as Windows-1252, and the bytes
    Windows-1252 has no character for turned into spaces"""

    def char(byte: int) -> str:
        try:
            return bytes([byte]).decode("cp1252")
        except UnicodeDecodeError:
            return " "

    return "".join(char(byte) for byte in text.encode("utf-8"))


def test_reads_a_garbled_name_back() -> None:
    assert readable(garbled("中文")) == "中文"


CJK = [bytes([0xE4, 0xB8, byte]).decode("utf-8") for byte in range(0x80, 0xC0)]
"""U+4E00 to U+4E3F: E4 B8 followed by each continuation byte, 0x80 to 0xBF"""


@pytest.mark.parametrize("char", [char for char in CJK if " " not in garbled(char)])
def test_reads_back_every_byte_windows_1252_has_a_character_for(char: str) -> None:
    assert readable(garbled(char)) == char


def test_keeps_what_comes_before_a_part_that_lost_bytes() -> None:
    # 址 is E5 9D 80 and 台 is E5 8F B0: Windows-1252 has no character for 0x9D or 0x8F
    name = "Example Telecom Co., Ltd., " + garbled("中文地址:台北市")
    assert readable(name) == "Example Telecom Co., Ltd."


def test_keeps_a_byte_order_mark_as_the_admin_worker_does() -> None:
    assert readable(garbled("\ufeff中文")) == "\ufeff中文"


def test_shows_what_was_lost_when_nothing_comes_before_it() -> None:
    assert readable(garbled("地址")) == "地� �"


@pytest.mark.parametrize(
    "name",
    ["Google LLC", "Société Générale", "Telefónica de España", "Ünitel GmbH", "中華電信", "Café  Bar", ""],
)
def test_leaves_names_that_are_not_garbled_alone(name: str) -> None:
    assert readable(name) == name


def test_from_cf_keeps_the_organisation_readable() -> None:
    cf = SimpleNamespace(asOrganization="Example Telecom Co., Ltd., " + garbled("中文地址:台北市"), country="TW")
    assert from_cf(cf) == Edge(organization="Example Telecom Co., Ltd.", country="TW")


def test_from_cf_without_an_organisation() -> None:
    assert from_cf(SimpleNamespace(country="TW")) == Edge(country="TW")
    assert from_cf(None) == Edge()
