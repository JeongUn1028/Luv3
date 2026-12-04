import { describe, expect, it } from "vitest";
import { findOverlapping, groupOverlapping } from "./overlap";

interface Dot {
  id: string;
  x: number;
  y: number;
}

const toPoint = ({ x, y }: Dot) => ({ x, y });

describe("findOverlapping", () => {
  it("누른 것과 가운데끼리 크기보다 가까운 것만 원래 순서대로 고르고, 누른 것도 넣는다", () => {
    // Arrange: 52px 핀. b는 30px 옆(겹침), c는 52px 옆(맞닿음), d는 멀다
    const pressed = { id: "a", x: 100, y: 100 };
    const items = [
      { id: "d", x: 300, y: 300 },
      { id: "b", x: 130, y: 100 },
      pressed,
      { id: "c", x: 100, y: 152 },
    ];

    // Act
    const overlapping = findOverlapping({ items, pressed, toPoint, sizePx: 52 });

    // Assert
    expect(overlapping.map(({ id }) => id)).toEqual(["b", "a"]);
  });

  it("목록에 누른 것이 없어도(화면 밖으로 셈) 누른 것은 돌려준다", () => {
    const pressed = { id: "a", x: 0, y: 0 };
    expect(findOverlapping({ items: [], pressed, toPoint, sizePx: 52 })).toEqual([pressed]);
  });
});

describe("groupOverlapping", () => {
  it("앞에서부터 보며 먼저 생긴 무리의 첫 점과 겹치면 그 무리에 넣는다", () => {
    // Arrange: 24px 점. 1·2는 같은 자리, 3은 멀고, 4는 1 자리로 돌아옴, 5는 2와 겹치지만 첫 점(1)과는 겹치지 않음
    const items = [
      { id: "1", x: 50, y: 50 },
      { id: "2", x: 60, y: 50 },
      { id: "3", x: 200, y: 50 },
      { id: "4", x: 50, y: 55 },
      { id: "5", x: 80, y: 50 },
    ];

    // Act
    const groups = groupOverlapping({ items, toPoint, sizePx: 24 });

    // Assert
    expect(groups.map((group) => group.map(({ id }) => id))).toEqual([["1", "2", "4"], ["3"], ["5"]]);
  });
});
