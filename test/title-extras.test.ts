import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { PersonDetail, SeasonDetail, TitleExtras } from "../src/catalog/shared.ts";
import { forgetCatalogExtras } from "../src/catalog/routes.ts";
import { get, migrate, needsDb, signedIn, type Person } from "./helpers.ts";
import { freshId, tmdbReplies } from "./tmdb.ts";

describe("a title's extras, a season and a person", needsDb, () => {
  let me: Person;
  before(async () => {
    await migrate();
    me = await signedIn();
  });

  test("a series' extras: its cast by part and episodes, its creators then directors and writers, and titles like it", async (t) => {
    forgetCatalogExtras();
    const id = freshId();
    const calls = tmdbReplies(t, (path) => {
      if (path === `/tv/${id}/aggregate_credits`)
        return {
          body: {
            cast: [{ id: 1, name: "Hyun Bin", profile_path: "/h.jpg", roles: [{ character: "Ri Jeong-hyeok", episode_count: 16 }], total_episode_count: 16 }],
            crew: [
              { id: 3, name: "A Director", department: "Directing", jobs: [{ job: "Director" }] },
              { id: 2, name: "The Writer", department: "Writing", jobs: [{ job: "Writer" }] },
              { id: 9, name: "A Grip", department: "Crew", jobs: [{ job: "Grip" }] },
            ],
          },
        };
      if (path === `/tv/${id}/recommendations`)
        return { body: { page: 1, total_pages: 1, results: [{ id: 7, name: "Like It", first_air_date: "2020-01-01", origin_country: ["KR"], original_language: "ko" }] } };
      if (path === `/tv/${id}`) return { body: { created_by: [{ id: 2, name: "The Writer" }] } };
      return { status: 404 };
    });

    const res = await get(`/api/catalog/tv/${id}/extras`, me.cookie);
    assert.equal(res.status, 200);
    const extras = (await res.json()) as TitleExtras;
    assert.deepEqual(extras.cast, [{ id: 1, name: "Hyun Bin", character: "Ri Jeong-hyeok", profilePath: "/h.jpg", episodes: 16 }]);
    assert.deepEqual(extras.makers, [
      { id: 2, name: "The Writer", job: "Creator" },
      { id: 3, name: "A Director", job: "Director" },
    ], "a creator once, then by job; no grips");
    assert.deepEqual(extras.similar.map((s) => [s.kind, s.name]), [["tv", "Like It"]]);

    await get(`/api/catalog/tv/${id}/extras`, me.cookie);
    assert.equal(calls.length, 3, "kept: the second visit asks TMDB nothing");
  });

  test("a season with its episodes and its own cast; one TMDB has not is not found", async (t) => {
    forgetCatalogExtras();
    const id = freshId();
    tmdbReplies(t, (path) =>
      path === `/tv/${id}/season/1`
        ? {
            body: {
              season_number: 1,
              name: "Season 1",
              air_date: "2019-12-14",
              episodes: [
                { episode_number: 1, name: "Episode 1", air_date: "2019-12-14", runtime: 72, still_path: "/s.jpg", vote_average: 8.04, vote_count: 20 },
                { episode_number: 2, name: "", air_date: "", vote_average: 0, vote_count: 0 },
              ],
              aggregate_credits: { cast: [{ id: 5, name: "Hu Ge", profile_path: null, roles: [{ character: "Mei Changsu", episode_count: 54 }], total_episode_count: 54 }], crew: [] },
            },
          }
        : { status: 404 },
    );
    const res = await get(`/api/catalog/tv/${id}/season/1`, me.cookie);
    assert.equal(res.status, 200);
    const season = (await res.json()) as SeasonDetail;
    assert.deepEqual(
      season.episodes.map((e) => [e.number, e.airDate, e.runtimeMinutes, e.score]),
      [
        [1, "2019-12-14", 72, 8],
        [2, null, null, null],
      ],
    );
    assert.deepEqual(season.cast, [{ id: 5, name: "Hu Ge", character: "Mei Changsu", profilePath: null, episodes: 54 }], "the season's own cast");
    assert.equal((await get(`/api/catalog/tv/${id}/season/9`, me.cookie)).status, 404);
  });

  test("an actor's work: their parts, each title once, appearances as themselves left out, the most known first", async (t) => {
    forgetCatalogExtras();
    const id = freshId();
    tmdbReplies(t, (path) =>
      path === `/person/${id}`
        ? {
            body: {
              id,
              name: "Son Ye-jin",
              biography: "An actor.",
              birthday: "1982-01-11",
              place_of_birth: "Daegu",
              profile_path: "/p.jpg",
              known_for_department: "Acting",
              combined_credits: {
                cast: [
                  { media_type: "tv", id: 1, name: "Less Known", first_air_date: "2010-01-01", vote_count: 5, character: "Ji-woo" },
                  { media_type: "tv", id: 2, name: "Crash Landing on You", first_air_date: "2019-12-14", vote_count: 1000, character: "Yoon Se-ri" },
                  { media_type: "tv", id: 3, name: "A Talk Show", first_air_date: "2020-01-01", vote_count: 50, character: "Self - Guest" },
                  { media_type: "movie", id: 4, title: "The Classic", release_date: "2003-01-30", vote_count: 300, character: "Ji-hye" },
                  { media_type: "movie", id: 4, title: "The Classic", release_date: "2003-01-30", vote_count: 300, character: "Ju-hee" },
                ],
                crew: [],
              },
            },
          }
        : { status: 404 },
    );
    const res = await get(`/api/catalog/person/${id}`, me.cookie);
    assert.equal(res.status, 200);
    const person = (await res.json()) as PersonDetail;
    assert.equal(person.name, "Son Ye-jin");
    assert.deepEqual(
      person.credits.map((c) => [c.name, c.role]),
      [
        ["Crash Landing on You", "Yoon Se-ri"],
        ["The Classic", "Ji-hye, Ju-hee"],
        ["Less Known", "Ji-woo"],
      ],
    );
  });

  test("signed out, none of it", async () => {
    assert.equal((await get("/api/catalog/person/1")).status, 401);
    assert.equal((await get("/api/catalog/tv/1/season/1")).status, 401);
    assert.equal((await get("/api/catalog/tv/1/extras")).status, 401);
  });
});
