import case
import case_search


def test_judge_only_exact_pair():
    assert case.judge("s3", "w1")
    assert not case.judge("s3", "w2")
    assert not case.judge("s1", "w1")


def test_clue_texts():
    assert case.clue_texts(["c1", "nope", "c6"])[0].startswith("The display inventory")
    assert len(case.clue_texts(["c1", "nope", "c6"])) == 2


def test_six_unique_clues_in_four_rooms():
    assert len(case.ROOMS) == 4 and len(case.CLUES) == 6 and len(case.SUSPECTS) == 5


def test_public_case_hides_private_fields():
    text = str(case.public_case())
    assert "hides" not in text and "knows" not in text and "killer" not in text


def test_search_finds_and_misses():
    hits = case_search.search("what does the inventory list?")
    assert hits and hits[0]["source"] == "inventory"
    assert case_search.search("zebra spaceship") == []
    assert case_search.search("the of and") == []


def test_case_files_do_not_label_the_answer():
    for doc in case_search.DOCS:
        low = doc["text"].lower()
        assert "killer" not in low and "victor hale" not in low and "guilty" not in low
