import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AI_SEARCH_USER_AGENTS, buildRobots } from "../../../lib/geo/robotsPolicy";

describe("buildRobots", () => {
    it("aponta sitemap da vitrine e lista bots de IA", () => {
        const robots = buildRobots("marketing");
        assert.equal(robots.sitemap, "https://www.zampell.com.br/sitemap.xml");
        assert.equal(robots.host, "www.zampell.com.br");
        const rules = Array.isArray(robots.rules) ? robots.rules : [robots.rules];
        const agents = rules.flatMap((r) =>
            Array.isArray(r.userAgent) ? r.userAgent : [r.userAgent]
        );
        for (const ua of AI_SEARCH_USER_AGENTS) {
            assert.ok(agents.includes(ua), `missing ${ua}`);
        }
        assert.ok(agents.includes("*"));
    });

    it("no app aponta sitemap do app", () => {
        const robots = buildRobots("app");
        assert.match(String(robots.sitemap), /sitemap\.xml$/);
        assert.equal(robots.host, undefined);
    });
});
