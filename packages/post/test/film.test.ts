import assert from "node:assert/strict";
import { test } from "node:test";
import { Catalog } from "@crystal/agent";
import { filmOperations } from "@crystal/post/agent";
import { FilmGrade, type FilmOptions } from "@crystal/post/film";

test("film controls update atomically and reset to the authored look", () => {
  const shadows: [number, number, number] = [-0.2, 0, 0.2];
  const film = new FilmGrade({ kelvin: 5600, shadows, stops: 0.12 });
  const authored = film.inspect();
  shadows[0] = 1;
  assert.equal(film.inspect().shadows[0], -0.2);
  film.configure({ tint: 0.25, stops: -0.2, highlights: [0.4, 0, -0.1] });
  const current = film.inspect();
  assert.equal(current.kelvin, 5600);
  assert.equal(current.stops, -0.2);
  assert.deepEqual(current.shadows, authored.shadows);
  for (const bad of [
    { kelvin: 3999 },
    { kelvin: 25001 },
    { stops: -8.01 },
    { stops: 100 },
    { tint: 1.001 },
    { tint: -1.001 },
    { shadows: [0, 0, -1.01] },
    { highlights: [0, Number.NaN, 0] },
    { saturation: 2.1 },
    { toe: -1 },
    { shoulder: 1.1 },
    { bleach: 1.1 },
    { vignette: Infinity },
    { grain: -0.1 },
  ] satisfies FilmOptions[]) {
    assert.throws(() => film.configure({ kelvin: 4200, ...bad }), RangeError);
    assert.deepEqual(film.inspect(), current);
  }
  film.reset();
  assert.deepEqual(film.inspect(), authored);
});

test("film edits require write access, validate patches and restore the camera look", async () => {
  const grade = new FilmGrade({ bleach: 0.3, kelvin: 5000 });
  const catalog = new Catalog();
  const remove = catalog.install(filmOperations(grade, "lens.grade"));
  try {
    const read = catalog.connect(["read"]),
      write = catalog.connect(["write"]);
    const start = await read.invoke("lens.grade.stats");
    assert.ok(start.ok);
    assert.deepEqual(start.value, grade.inspect());
    assert.equal((await read.invoke("lens.grade.set", { grain: 0.1 })).ok, false);
    assert.equal(
      (await write.invoke("lens.grade.set", { highlights: [1], kelvin: 8000 })).ok,
      false,
    );
    assert.equal((await write.invoke("lens.grade.set", { wgsl: "a" })).ok, false);
    assert.equal(grade.inspect().kelvin, 5000);
    assert.equal(
      (await write.invoke("lens.grade.set", { shadows: [0, -0.2, 0.1], kelvin: 8000 })).ok,
      true,
    );
    assert.equal(grade.inspect().kelvin, 8000);
    assert.equal(grade.inspect().bleach, 0.3);
    assert.equal((await write.invoke("lens.grade.reset")).ok, true);
    assert.deepEqual(grade.inspect(), start.value);
  } finally {
    remove();
  }
});
