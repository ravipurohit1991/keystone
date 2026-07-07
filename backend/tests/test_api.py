import pytest
from fastapi.testclient import TestClient


def create_assumption(client: TestClient, title: str, **kwargs) -> dict:
    response = client.post("/api/assumptions", json={"title": title, **kwargs})
    assert response.status_code == 201
    return response.json()


def create_decision(client: TestClient, title: str, links: list[dict] | None = None) -> dict:
    response = client.post("/api/decisions", json={"title": title, "links": links or []})
    assert response.status_code == 201
    return response.json()


def test_health(client: TestClient) -> None:
    assert client.get("/api/health").json() == {"status": "ok"}


def test_link_loads_in_graph_payload(client: TestClient) -> None:
    rent = create_assumption(client, "Rent stays flat")
    move = create_decision(
        client,
        "Stay in the current flat",
        links=[{"source_type": "assumption", "source_id": rent["id"], "weight": 4}],
    )
    client.patch(f"/api/assumptions/{rent['id']}/status", json={"status": "shifted"})

    graph = client.get("/api/graph").json()
    link = next(link for link in graph["links"] if link["decision_id"] == move["id"])
    # 4 * 0.5 = 2.0 (the link's load) and 4 / 4 = 1.0 total weight, stress 0.5
    assert link["load"] == pytest.approx(2.0)
    decision = next(d for d in graph["decisions"] if d["id"] == move["id"])
    assert decision["stress"] == pytest.approx(0.5)


def test_demo_seed_links_carry_loads(client: TestClient) -> None:
    graph = client.post("/api/demo").json()
    non_zero = [link for link in graph["links"] if link["load"] > 0]
    assert non_zero, "Expected at least one stressed link in the demo seed"
    # The demo's analytics decision rests fully on broken credits + solo.
    for link in graph["links"]:
        assert "load" in link  # field always present, even when 0.0


def test_status_change_propagates_to_dependents(client: TestClient) -> None:
    rent = create_assumption(client, "Rent stays flat")
    move = create_decision(
        client,
        "Stay in the current flat",
        links=[{"source_type": "assumption", "source_id": rent["id"], "weight": 4}],
    )
    assert move["stress"] == 0.0

    response = client.patch(
        f"/api/assumptions/{rent['id']}/status",
        json={"status": "shifted", "note": "Landlord announced a raise"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["assumption"]["status"] == "shifted"
    assert body["affected"] == [
        {"id": move["id"], "title": "Stay in the current flat", "stress": 0.5}
    ]

    graph = client.get("/api/graph").json()
    assert graph["decisions"][0]["stress"] == 0.5
    assert len(graph["tremors"]) == 1
    assert graph["tremors"][0]["note"] == "Landlord announced a raise"


def test_stress_propagates_through_decision_links_with_damping(client: TestClient) -> None:
    broken = create_assumption(client, "Credits last")
    holding = create_assumption(client, "Team stays")
    base = create_decision(
        client,
        "Self-host everything",
        links=[{"source_type": "assumption", "source_id": broken["id"], "weight": 5}],
    )
    dependent = create_decision(
        client,
        "Skip the ops hire",
        links=[
            {"source_type": "decision", "source_id": base["id"], "weight": 2},
            {"source_type": "assumption", "source_id": holding["id"], "weight": 2},
        ],
    )
    client.patch(f"/api/assumptions/{broken['id']}/status", json={"status": "broken"})

    decisions = {d["id"]: d for d in client.get("/api/decisions").json()}
    assert decisions[base["id"]]["stress"] == pytest.approx(1.0)
    # (2 * 1.0 * 0.7 + 2 * 0.0) / 4
    assert decisions[dependent["id"]]["stress"] == pytest.approx(0.35)


def test_reaffirm_absorbs_current_stress(client: TestClient) -> None:
    visa = create_assumption(client, "Visa rules stable")
    berlin = create_decision(
        client,
        "Move to Berlin",
        links=[{"source_type": "assumption", "source_id": visa["id"], "weight": 5}],
    )
    client.patch(f"/api/assumptions/{visa['id']}/status", json={"status": "shifted"})

    response = client.post(
        f"/api/decisions/{berlin['id']}/reviews",
        json={"action": "reaffirm", "note": "Worth it even with visa friction"},
    )
    assert response.status_code == 201
    assert response.json()["stress"] == 0.0

    graph = client.get("/api/graph").json()
    link = graph["links"][0]
    assert link["absorbed"] is True
    assert link["absorbed_note"] == "Worth it even with visa friction"


def test_revise_supersedes_and_keeps_only_standing_foundations(client: TestClient) -> None:
    broken = create_assumption(client, "Cloud credits last")
    holding = create_assumption(client, "Small-team market")
    original = create_decision(
        client,
        "Self-host analytics",
        links=[
            {"source_type": "assumption", "source_id": broken["id"], "weight": 4},
            {"source_type": "assumption", "source_id": holding["id"], "weight": 2},
        ],
    )
    client.patch(f"/api/assumptions/{broken['id']}/status", json={"status": "broken"})

    response = client.post(
        f"/api/decisions/{original['id']}/reviews",
        json={
            "action": "revise",
            "note": "Credits are gone; buy the cheap hosted tier instead",
            "new_title": "Use hosted analytics (starter tier)",
        },
    )
    assert response.status_code == 201
    revised = response.json()
    assert revised["title"] == "Use hosted analytics (starter tier)"
    assert revised["stress"] == 0.0

    graph = client.get("/api/graph").json()
    old = next(d for d in graph["decisions"] if d["id"] == original["id"])
    assert old["state"] == "superseded"
    assert old["superseded_by_id"] == revised["id"]

    carried = [link for link in graph["links"] if link["decision_id"] == revised["id"]]
    assert [(link["source_type"], link["source_id"]) for link in carried] == [
        ("assumption", holding["id"])
    ]


def test_circular_and_duplicate_links_rejected(client: TestClient) -> None:
    first = create_decision(client, "First")
    second = create_decision(
        client,
        "Second",
        links=[{"source_type": "decision", "source_id": first["id"], "weight": 3}],
    )
    circular = client.post(
        f"/api/decisions/{first['id']}/links",
        json={"source_type": "decision", "source_id": second["id"], "weight": 3},
    )
    assert circular.status_code == 409

    duplicate = client.post(
        f"/api/decisions/{second['id']}/links",
        json={"source_type": "decision", "source_id": first["id"], "weight": 1},
    )
    assert duplicate.status_code == 409


def test_deleting_assumption_removes_its_links(client: TestClient) -> None:
    doomed = create_assumption(client, "Temporary belief")
    create_decision(
        client,
        "Something built on it",
        links=[{"source_type": "assumption", "source_id": doomed["id"], "weight": 3}],
    )
    assert client.delete(f"/api/assumptions/{doomed['id']}").status_code == 204

    graph = client.get("/api/graph").json()
    assert graph["links"] == []
    assert graph["assumptions"] == []


def test_demo_seed_loads_once(client: TestClient) -> None:
    response = client.post("/api/demo")
    assert response.status_code == 201
    graph = response.json()
    assert len(graph["assumptions"]) == 6
    assert len(graph["decisions"]) == 6

    by_title = {d["title"]: d for d in graph["decisions"]}
    assert by_title["Self-host product analytics"]["stress"] == pytest.approx(0.8)
    assert by_title["Ship a single-region EU deployment"]["stress"] == pytest.approx(0.6875)
    assert by_title["Use SQLite in production"]["stress"] == 0.0

    assert client.post("/api/demo").status_code == 409
