"""Shortest and shadiest walk between two points, as in the shade-routing pipeline.

Same weights as pipeline/route_demo.py of jasuoh/test_maps, but it reads
output/edges_shade.gpkg directly and needs only the standard library.
"""
import heapq
import math
import sqlite3
from collections import defaultdict


def load(src, wkb, hour):
    """Graph as {node: {node: (length, shade, points)}} plus node positions."""
    graph, at = defaultdict(dict), {}
    db = sqlite3.connect(src / "edges_shade.gpkg")
    for geom, u, v, length, shade in db.execute(f"select geom, u, v, length, shade_{hour:02d} from edges"):
        pts = [p for _, part in wkb(geom) for p in part]
        at.setdefault(u, pts[0])
        at.setdefault(v, pts[-1])
        if v not in graph[u] or length < graph[u][v][0]:
            graph[u][v] = (length, shade, pts)
    return graph, at


def shortest(graph, a, b, weight):
    best, prev, queue = {a: 0.0}, {}, [(0.0, a)]
    while queue:
        d, n = heapq.heappop(queue)
        if n == b:
            break
        if d > best[n]:
            continue
        for m, edge in graph[n].items():
            nd = d + weight(edge)
            if nd < best.get(m, math.inf):
                best[m], prev[m] = nd, n
                heapq.heappush(queue, (nd, m))
    path = [b]
    while path[-1] != a:
        path.append(prev[path[-1]])
    return path[::-1]


def routes(src, wkb, start, end, hour=15, factor=2.0, detour=0.25):
    graph, at = load(src, wkb, hour)
    near = lambda p: min(at, key=lambda n: math.dist(at[n], p))
    a, b = near(start), near(end)

    def stats(path):
        edges = [graph[u][v] for u, v in zip(path, path[1:])]
        length = sum(e[0] for e in edges)
        return {"length": length, "shade": sum(e[0] * e[1] for e in edges) / length, "lines": [e[2] for e in edges]}

    short = stats(shortest(graph, a, b, lambda e: e[0]))
    while True:
        shady = stats(shortest(graph, a, b, lambda e: e[0] * (1 + factor * (1 - e[1]))))
        if shady["length"] <= short["length"] * (1 + detour) or factor <= 0.25:
            return {"shortest": short, "shadiest": shady}
        factor -= 0.25
