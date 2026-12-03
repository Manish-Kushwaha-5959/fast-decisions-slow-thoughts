"""Dataset loading and normalization tests."""

from app.api.services.data_service import DataService


class TestDataServiceLoading:
    """Tests for DataService.load_all and normalization integrity."""

    def test_load_all_returns_expected_record_counts(self):
        """All datasets load: 150 records total (90 historical + 30 post11 + 30 demo)."""
        service = DataService()
        records = service.load_all()
        assert len(records) == 150

    def test_dataset_tags(self):
        """Records are tagged with correct dataset values."""
        service = DataService()
        records = service.load_all()
        datasets = {r["dataset"] for r in records}
        assert datasets == {"historical_mocked", "post_phase11_mocked", "demo_mocked"}

    def test_record_fields_normalized(self):
        """Records have normalized core fields."""
        service = DataService()
        records = service.load_all()
        r = records[0]
        assert r["run_id"]
        assert r["mode"] in ("A", "B", "C")
        assert r["execution_type"] in ("mocked", "live")

    def test_mode_a_jev_fields_null(self):
        """Mode A records have null Jev token fields (never 0)."""
        service = DataService()
        records = service.load_all()
        mode_a = [r for r in records if r["mode"] == "A"]
        assert len(mode_a) > 0
        for r in mode_a:
            assert r["jev_input_tokens"] is None
            assert r["jev_output_tokens"] is None
            assert r["jev_total_tokens"] is None

    def test_mode_b_and_c_have_jev_tokens(self):
        """Mode B/C records have non-null Jev token fields where data exists."""
        service = DataService()
        records = service.load_all()
        for mode in ("B", "C"):
            recs = [r for r in records if r["mode"] == mode]
            assert len(recs) > 0
            for r in recs:
                assert r["jev_input_tokens"] is not None

    def test_verification_outcomes_valid(self):
        """Outcomes are one of verified/failed/unverifiable or None."""
        service = DataService()
        records = service.load_all()
        valid = {"verified", "failed", "unverifiable", None}
        for r in records:
            assert r["outcome"] in valid

    def test_outcome_counts_sum_to_total(self):
        """verified + failed + unverifiable == total records."""
        service = DataService()
        records = service.load_all()
        counts = {"verified": 0, "failed": 0, "unverifiable": 0}
        for r in records:
            if r["outcome"] in counts:
                counts[r["outcome"]] += 1
        assert counts["verified"] + counts["failed"] + counts["unverifiable"] == len(records)
