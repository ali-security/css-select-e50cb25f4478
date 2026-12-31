var CSSselect = require("..");
var makeDom = require("htmlparser2").parseDOM;
var DomUtils = require("domutils");
var bools = require("boolbase");
var assert = require("assert");

var dom = makeDom("<div id=foo><p>foo</p></div>")[0];
var xmlDom = makeDom("<DiV id=foo><P>foo</P></DiV>", { xmlMode: true })[0];

//the default adapter, counting the calls of `getName`
function getCountingAdapter(counter) {
    var adapter = {};

    Object.keys(DomUtils).forEach(function(key) {
        adapter[key] = DomUtils[key];
    });

    adapter.getName = function(node) {
        counter.calls++;
        return DomUtils.getName(node);
    };

    return adapter;
}

describe("API", function() {
    describe("removes duplicates", function() {
        it("between identical trees", function() {
            var matches = CSSselect.selectAll("div", [dom, dom]);
            assert.equal(matches.length, 1, "Removes duplicate matches");
        });
        it("between a superset and subset", function() {
            var matches = CSSselect.selectAll("p", [dom, dom.children[0]]);
            assert.equal(matches.length, 1, "Removes duplicate matches");
        });
        it("betweeen a subset and superset", function() {
            var matches = CSSselect.selectAll("p", [dom.children[0], dom]);
            assert.equal(matches.length, 1, "Removes duplicate matches");
        });
    });

    describe("can be queried by function", function() {
        it("in `is`", function() {
            assert(
                CSSselect.is(dom, function(elem) {
                    return elem.attribs.id === "foo";
                })
            );
        });
        //probably more cases should be added here
    });

    describe("selectAll", function() {
        it("should query array elements directly when they have no parents", function() {
            var divs = [dom];
            assert.deepEqual(CSSselect.selectAll("div", divs), divs);
        });
        it("should query array elements directly when they have parents", function() {
            var ps = CSSselect.selectAll("p", [dom]);
            assert.deepEqual(CSSselect.selectAll("p", ps), ps);
        });
    });

    describe("general sibling combinator", function() {
        var divs = "<div></div>".repeat(100);

        it("should not revisit siblings for chained general sibling combinators", function() {
            var siblingsDom = makeDom("<section>" + divs + "</section>");
            var counter = { calls: 0 };
            var adapter = getCountingAdapter(counter);

            assert.equal(CSSselect.selectAll("article ~ div ~ div", siblingsDom, { adapter: adapter }).length, 0);
            assert(counter.calls < 15000, "getName was called " + counter.calls + " times");
        });

        it("should not revisit siblings when querying below an element", function() {
            var section = makeDom("<body><section>" + divs + "</section></body>")[0].children[0];
            var counter = { calls: 0 };
            var adapter = getCountingAdapter(counter);

            assert.equal(CSSselect.selectAll("article ~ div ~ div", section, { adapter: adapter }).length, 0);
            assert(counter.calls < 15000, "getName was called " + counter.calls + " times");
        });

        it("should not revisit siblings for chained general sibling combinators in :has", function() {
            var siblingsDom = makeDom("<section>" + divs + "</section>");
            var counter = { calls: 0 };
            var adapter = getCountingAdapter(counter);

            assert.equal(
                CSSselect.selectAll("section:has(> article ~ div ~ div)", siblingsDom, { adapter: adapter }).length,
                0
            );
            assert(counter.calls < 15000, "getName was called " + counter.calls + " times");
        });

        it("should not revisit siblings for general sibling combinators in :matches", function() {
            var siblingsDom = makeDom("<section>" + divs + "</section>");
            var counter = { calls: 0 };
            var adapter = getCountingAdapter(counter);

            assert.equal(
                CSSselect.selectAll(":matches(article ~ div) ~ div", siblingsDom, { adapter: adapter }).length,
                0
            );
            assert(counter.calls < 15000, "getName was called " + counter.calls + " times");
        });

        it("should match chained general sibling combinators", function() {
            var siblingsDom = makeDom("<section><a></a><div id=x></div><b></b><div id=y></div><p></p></section>");
            var matches = CSSselect.selectAll("a ~ b ~ div, a ~ div ~ p", siblingsDom);

            assert.deepEqual(
                matches.map(function(elem) {
                    return elem.attribs.id || elem.name;
                }),
                ["y", "p"]
            );
        });

        it("should support chained sibling combinators on primitive nodes", function() {
            var names = ["a", "b", "c"];
            var nodes = [0, 1, 2];
            var adapter = {
                isTag: function() {
                    return true;
                },
                getName: function(node) {
                    return names[node];
                },
                getChildren: function() {
                    return [];
                },
                getParent: function() {
                    return null;
                },
                getSiblings: function() {
                    return nodes;
                },
                getAttributeValue: function(node, name) {
                    return name === "id" ? names[node] : undefined;
                },
                hasAttrib: function() {
                    return false;
                },
                getText: function() {
                    return "";
                },
                removeSubsets: function(list) {
                    return list;
                },
                existsOne: function(test, elems) {
                    return elems.some(test);
                },
                findAll: function(test, elems) {
                    return elems.filter(test);
                }
            };

            assert.deepEqual(CSSselect.selectAll("a ~ b ~ c", nodes, { adapter: adapter }), [2]);
        });

        it("should support chained sibling combinators below a primitive root", function() {
            var elements = [{ name: "a" }, { name: "b" }, { name: "c" }];
            var adapter = {
                isTag: function(node) {
                    return typeof node === "object";
                },
                getName: function(node) {
                    return node.name;
                },
                getChildren: function(node) {
                    return node === "root" ? elements : [];
                },
                getParent: function() {
                    return "root";
                },
                getSiblings: function() {
                    return elements;
                },
                getAttributeValue: function(node, name) {
                    return name === "id" ? node.name : undefined;
                },
                hasAttrib: function() {
                    return false;
                },
                getText: function() {
                    return "";
                },
                removeSubsets: function(list) {
                    return list;
                },
                existsOne: function(test, elems) {
                    return elems.some(test);
                },
                findAll: function(test, elems) {
                    return elems.filter(test);
                }
            };

            assert.deepEqual(CSSselect.selectAll("a ~ b ~ c", "root", { adapter: adapter }), [elements[2]]);
        });

        it("should not reuse sibling results across :has anchors", function() {
            var hasDom = makeDom("<div id=outer><div id=inner><p></p><b></b><c></c></div></div>");
            var matches = CSSselect.selectAll("div:has(:scope > p ~ b ~ c)", hasDom);

            assert.deepEqual(
                matches.map(function(elem) {
                    return elem.attribs.id;
                }),
                ["inner"]
            );
        });

        it("should not reuse sibling results across primitive :has anchors", function() {
            var inner = [{ name: "p", parent: 2 }, { name: "b", parent: 2 }, { name: "c", parent: 2 }];
            var outer = [2, { name: "b", parent: 1 }];

            function children(node) {
                if (node === "root") return [1];
                if (node === 1) return outer;
                if (node === 2) return inner;
                return [];
            }
            function parentOf(node) {
                if (typeof node === "number") return node === 1 ? null : 1;
                return node.parent;
            }
            function isTag(node) {
                return node !== "root";
            }
            function existsOne(test, nodes) {
                return nodes.some(function(node) {
                    return isTag(node) && (test(node) || existsOne(test, children(node)));
                });
            }
            function findAll(test, nodes) {
                var result = [];

                nodes.forEach(function(node) {
                    if (!isTag(node)) return;
                    if (test(node)) result.push(node);
                    result.push.apply(result, findAll(test, children(node)));
                });

                return result;
            }

            var adapter = {
                isTag: isTag,
                getName: function(node) {
                    return typeof node === "number" ? "div" : node.name;
                },
                getChildren: children,
                getParent: parentOf,
                getSiblings: function(node) {
                    if (node === "root") return [node];
                    var parent = parentOf(node);
                    return parent === null ? [node] : children(parent);
                },
                getAttributeValue: function(node, name) {
                    return name === "id" && typeof node === "number" ? String(node) : undefined;
                },
                hasAttrib: function() {
                    return false;
                },
                getText: function() {
                    return "";
                },
                removeSubsets: function(list) {
                    return list;
                },
                existsOne: existsOne,
                findAll: findAll
            };

            assert.deepEqual(CSSselect.selectAll("div:has(:scope > p ~ b ~ c)", "root", { adapter: adapter }), [2]);
        });

        it("should match chained siblings when `WeakMap` is not available", function() {
            var hasDom = makeDom("<div><p></p><b></b><c></c></div>");
            var OriginalWeakMap = global.WeakMap;

            global.WeakMap = undefined;
            try {
                assert.equal(CSSselect.selectAll("div:has(:scope > p ~ b ~ c)", hasDom).length, 1);
            } finally {
                global.WeakMap = OriginalWeakMap;
            }
        });

        it("should read the whole context again when a compiled query is reused", function() {
            var children = makeDom("<section><a></a><b></b><p></p><div></div></section>")[0].children;
            var b = children[1];
            var d = children[3];
            var context = [d, d];
            var query = CSSselect.compile(":scope ~ p ~ div", {}, context);

            assert.equal(query(d), false);
            context[1] = b;
            assert.equal(query(d), true);
        });
    });

    describe("unsatisfiable and universally valid selectors", function() {
        it("in :not", function() {
            var func = CSSselect._compileUnsafe(":not(*)");
            assert.equal(func, bools.falseFunc);
            func = CSSselect._compileUnsafe(":not(:nth-child(-1n-1))");
            assert.equal(func, bools.trueFunc);
            func = CSSselect._compileUnsafe(":not(:not(:not(*)))");
            assert.equal(func, bools.falseFunc);
        });

        it("in :has", function() {
            var matches = CSSselect.selectAll(":has(*)", [dom]);
            assert.equal(matches.length, 1);
            assert.equal(matches[0], dom);
            var func = CSSselect._compileUnsafe(":has(:nth-child(-1n-1))");
            assert.equal(func, bools.falseFunc);
        });

        it("should skip unsatisfiable", function() {
            var func = CSSselect._compileUnsafe("* :not(*) foo");
            assert.equal(func, bools.falseFunc);
        });

        it("should promote universally valid", function() {
            var func = CSSselect._compileUnsafe("*, foo");
            assert.equal(func, bools.trueFunc);
        });
    });

    describe(":matches", function() {
        it("should select multiple elements", function() {
            var matches = CSSselect.selectAll(":matches(p, div)", [dom]);
            assert.equal(matches.length, 2);
            matches = CSSselect.selectAll(":matches(div, :not(div))", [dom]);
            assert.equal(matches.length, 2);
            matches = CSSselect.selectAll(":matches(boo, baa, tag, div, foo, bar, baz)", [dom]);
            assert.equal(matches.length, 1);
            assert.equal(matches[0], dom);
        });

        it("should strip quotes", function() {
            var matches = CSSselect.selectAll(":matches('p, div')", [dom]);
            assert.equal(matches.length, 2);
            matches = CSSselect.selectAll(':matches("p, div")', [dom]);
            assert.equal(matches.length, 2);
        });
    });

    describe("parent selector (<)", function() {
        it("should select the right element", function() {
            var matches = CSSselect.selectAll("p < div", [dom]);
            assert.equal(matches.length, 1);
            assert.equal(matches[0], dom);
        });
        it("should not select nodes without children", function() {
            var matches = CSSselect.selectAll("p < div", [dom]);
            assert.deepEqual(matches, CSSselect.selectAll("* < *", [dom]));
        });
    });

    describe("selectOne", function() {
        it("should select elements in traversal order", function() {
            var match = CSSselect.selectOne("p", [dom]);
            assert.equal(match, dom.children[0]);
            match = CSSselect.selectOne(":contains(foo)", [dom]);
            assert.equal(match, dom);
        });
        it("should take shortcuts when applicable", function() {
            //TODO this is currently only visible in coverage reports
            var match = CSSselect.selectOne(bools.falseFunc, [dom]);
            assert.equal(match, null);
            match = CSSselect.selectOne("*", []);
            assert.equal(match, null);
        });
    });

    describe("options", function() {
        var opts = { xmlMode: true };
        it("should recognize xmlMode in :has and :not", function() {
            assert(CSSselect.is(xmlDom, "DiV:has(P)", opts));
            assert(CSSselect.is(xmlDom, "DiV:not(div)", opts));
            assert(CSSselect.is(xmlDom.children[0], "DiV:has(P) :not(p)", opts));
        });

        it("should be strict", function() {
            var opts = { strict: true };
            assert.throws(CSSselect.compile.bind(null, ":checkbox", opts), Error);
            assert.throws(CSSselect.compile.bind(null, "[attr=val i]", opts), Error);
            assert.throws(CSSselect.compile.bind(null, "[attr!=val]", opts), Error);
            assert.throws(CSSselect.compile.bind(null, "[attr!=val i]", opts), Error);
            assert.throws(CSSselect.compile.bind(null, "foo < bar", opts), Error);
            assert.throws(CSSselect.compile.bind(null, ":not(:parent)", opts), Error);
            assert.throws(CSSselect.compile.bind(null, ":not(a > b)", opts), Error);
            assert.throws(CSSselect.compile.bind(null, ":not(a, b)", opts), Error);
        });

        it("should recognize contexts", function() {
            var div = CSSselect.selectAll("div", [dom]),
                p = CSSselect.selectAll("p", [dom]);

            assert.equal(CSSselect.selectOne("div", div, { context: div }), div[0]);
            assert.equal(CSSselect.selectOne("div", div, { context: p }), null);
            assert.deepEqual(CSSselect.selectAll("p", div, { context: div }), p);
        });
    });
});
