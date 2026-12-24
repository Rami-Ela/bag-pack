import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";

const request = (path: string) => new NextRequest(new URL(path, "http://localhost"));

describe("proxy without a session cookie", () => {
  it("lets the invite page through", () => {
    const res = proxy(request("/join/abc"));
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("still sends app pages to login", () => {
    const res = proxy(request("/trips/x"));
    expect(res.headers.get("location")).toBe("http://localhost/login");
  });

  it("still answers 401 to the join API", async () => {
    const res = proxy(request("/api/invites/x"));
    expect(res.status).toBe(401);
  });
});
