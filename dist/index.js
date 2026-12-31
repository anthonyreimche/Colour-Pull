//#region src/oklab.ts
var e = Math.PI / 180, t = 29.23, n = (e) => ((e + 180) % 360 + 360) % 360 - 180, r = (e) => (e % 360 + 360) % 360, i = (n) => [Math.cos((n + t) * e), Math.sin((n + t) * e)], a = (n, i) => r(Math.atan2(i, n) / e - t), o = (e) => e <= .04045 ? e / 12.92 : ((e + .055) / 1.055) ** 2.4, s = (e) => e <= .0031308 ? e * 12.92 : 1.055 * e ** (1 / 2.4) - .055, c = [
	[
		.4122214708,
		.5363325363,
		.0514459929
	],
	[
		.2119034982,
		.6806995451,
		.1073969566
	],
	[
		.0883024619,
		.2817188376,
		.6299787005
	]
], l = [
	[
		.2104542553,
		.793617785,
		-.0040720468
	],
	[
		1.9779984951,
		-2.428592205,
		.4505937099
	],
	[
		.0259040371,
		.7827717662,
		-.808675766
	]
], u = [
	[
		1,
		.3963377774,
		.2158037573
	],
	[
		1,
		-.1055613458,
		-.0638541728
	],
	[
		1,
		-.0894841775,
		-1.291485548
	]
], d = [
	[
		4.0767416621,
		-3.3077115913,
		.2309699292
	],
	[
		-1.2684380046,
		2.6097574011,
		-.3413193965
	],
	[
		-.0041960863,
		-.7034186147,
		1.707614701
	]
], f = (e, [t, n, r]) => [
	e[0][0] * t + e[0][1] * n + e[0][2] * r,
	e[1][0] * t + e[1][1] * n + e[1][2] * r,
	e[2][0] * t + e[2][1] * n + e[2][2] * r
];
function p(e) {
	let [t, n, r] = f(c, e);
	return f(l, [
		Math.cbrt(t),
		Math.cbrt(n),
		Math.cbrt(r)
	]);
}
var m = (e, t, n) => p([
	o(e),
	o(t),
	o(n)
]);
function h(e) {
	let [t, n, r] = f(u, e);
	return f(d, [
		t ** 3,
		n ** 3,
		r ** 3
	]);
}
function g(e) {
	let [t, n, r] = h(e).map((e) => s(Math.min(1, Math.max(0, e))));
	return [
		t,
		n,
		r
	];
}
//#endregion
//#region src/pull.ts
var _ = 1.2, v = 6, y = 1 / Math.sqrt(v), b = .7, x = 180, S = 2.2, C = .9, ee = .9999;
function te(t) {
	let n = t.map((t) => {
		let n = t.reach ?? x, r = n / S * e;
		return {
			to: i(t.hue),
			home: i(t.home ?? t.hue),
			amount: t.amount,
			owns: Math.min(1, Math.max(0, (178 - n) / 100)) ** 1.4,
			keeps: t.keep ?? 1,
			width: r,
			push: Math.max(y, r)
		};
	}), r = n.map((e) => ({
		...e,
		owns: 0,
		amount: e.amount * (1 - e.owns)
	})), a = n.map((e, t) => {
		if (!e.owns || !e.keeps) return 0;
		let i = w(e, e.home), a = [n.filter((e, n) => n !== t), r].map((t) => {
			let [n, r] = T(e.home, t);
			return Math.hypot(i[0] - n, i[1] - r);
		});
		return C * Math.sqrt(Math.min(1, Math.max(...a)));
	});
	return n.map((e, t) => ({
		...e,
		width: Math.max(e.width, a[t])
	}));
}
function w({ to: e, amount: t }, [n, r]) {
	let i = Math.max(0, t);
	return [(1 - i) * n + i * e[0], (1 - i) * r + i * e[1]];
}
function T([e, t], n) {
	let [r, i] = [e, t];
	for (let { to: e, amount: t, owns: a } of n) {
		if (t >= 0 || a === 1) continue;
		let n = -t * (1 - a) * Math.hypot(r, i) * Math.exp(v * (r * e[0] + i * e[1] - 1));
		r -= n * e[0], i -= n * e[1];
	}
	let a = Math.hypot(r, i);
	if (a > 1e-6) {
		let [e, t, o, s] = [
			0,
			0,
			0,
			0
		];
		for (let { to: c, amount: l, owns: u } of n) {
			let n = Math.min(ee, l * (1 - u));
			if (n <= 0) continue;
			let d = Math.exp(_ * (r * c[0] + i * c[1]) / a), f = n * n * d;
			e += f * c[0], t += f * c[1], o += f, s += n / (1 - n) * d;
		}
		if (o > 0) {
			let n = s / (1 + s);
			r = (1 - n) * r + n * a * e / o, i = (1 - n) * i + n * a * t / o;
		}
	}
	let [o, s, c, l] = [
		0,
		0,
		0,
		1
	];
	for (let r of n) {
		if (!r.owns) continue;
		let n = Math.exp((e * r.home[0] + t * r.home[1] - 1) / (r.width * r.width)), i = r.owns * r.keeps * (1 - (1 - n) * (1 - n)), [a, u] = w(r, [e, t]);
		o += i * a, s += i * u, c += i, l *= 1 - i;
	}
	c > 1e-6 && (r = l * r + (1 - l) * o / c, i = l * i + (1 - l) * s / c);
	for (let { to: a, amount: o, owns: s, push: c } of n) {
		if (o >= 0 || !s) continue;
		let n = -o * s * Math.hypot(r, i) * Math.exp((e * a[0] + t * a[1] - 1) / (c * c));
		r -= n * a[0], i -= n * a[1];
	}
	return [r, i];
}
function E(t) {
	let n = Array.from({ length: 180 }, (e, n) => t(i(n * 2))), r = 2 * Math.sin(e), a = (e) => {
		let t = 0, [i, a] = [0, 0];
		for (let o = 0; o <= 180; o++) {
			let [s, c] = n[o % 180], l = 1 + e * (1 - Math.min(1, Math.hypot(s, c)));
			o && (t = Math.max(t, Math.hypot(l * s - i, l * c - a) / r)), [i, a] = [l * s, l * c];
		}
		return t;
	};
	if (a(b) <= 1.95) return b;
	let [o, s] = [0, b];
	for (let e = 0; e < 9; e++) {
		let e = (o + s) / 2;
		a(e) <= 1.95 ? o = e : s = e;
	}
	return o;
}
//#endregion
//#region src/light.ts
var ne = 2, re = .02, ie = .18, ae = 1.15, D = 24, O = 4;
function k() {
	return [
		(e) => [
			1,
			e,
			0
		],
		(e) => [
			1 - e,
			1,
			0
		],
		(e) => [
			0,
			1,
			e
		],
		(e) => [
			0,
			1 - e,
			1
		],
		(e) => [
			e,
			0,
			1
		],
		(e) => [
			1,
			0,
			1 - e
		]
	].flatMap((e) => Array.from({ length: 600 }, (t, n) => {
		let [r, i, a] = m(...e(n / 600));
		return {
			at: (Math.atan2(a, i) + 2 * Math.PI) % (2 * Math.PI),
			bright: r,
			strong: Math.hypot(i, a)
		};
	})).sort((e, t) => e.at - t.at);
}
function A(e, t, n) {
	return Array.from({ length: n + 1 }, (n, r) => {
		let [i, a] = [0, 0];
		return e.forEach((n, o) => {
			let s = e[(o + 1) % e.length], c = (s.at - n.at + 2 * Math.PI) % (2 * Math.PI);
			i += c * (n[t] * Math.cos(r * n.at) + s[t] * Math.cos(r * s.at)) / 2, a += c * (n[t] * Math.sin(r * n.at) + s[t] * Math.sin(r * s.at)) / 2;
		}), [i / (r ? Math.PI : 2 * Math.PI), a / Math.PI];
	});
}
var j = k(), M = A(j, "bright", 3), N = A(j, "strong", 2);
function P(e, t, n) {
	let r = Math.atan2(n, t);
	return e.reduce((e, [t, n], i) => e + t * Math.cos(i * r) + n * Math.sin(i * r), 0);
}
function F(e, t) {
	let n = e[0] * e[0] + e[1] * e[1] + e[2] * e[2], r = e[0] * t[0] + e[1] * t[1] + e[2] * t[2], i = t[0] * t[0] + t[1] * t[1] + t[2] * t[2], [a, o, s, c] = [
		1,
		.7,
		.9,
		1
	];
	for (let l = 0; l < 14; l++) {
		let l = n * a + r * o + e[2] * s, u = r * a + i * o + t[2] * s, d = e[2] * a + t[2] * o + s;
		c = Math.hypot(l, u, d), [a, o, s] = [
			l / c,
			u / c,
			d / c
		];
	}
	return Math.sqrt(c);
}
function oe(e, t) {
	let n = e.length, r = 2 * Math.PI / n, a = t.filter((e) => e.weight * e.grip > 0).map((e) => {
		let t = i(e.hue);
		return {
			to: t,
			by: Math.min(ee, e.weight * e.grip),
			bright: P(M, t[0], t[1])
		};
	}), o = e.map(([e, t], n) => {
		let [i, o] = [Math.cos(n * r), Math.sin(n * r)], s = P(M, i, o), c = Math.min(1, Math.hypot(e, t)), l = c * c, [u, d, f] = [
			0,
			0,
			0
		];
		for (let e of a) {
			let t = Math.exp(_ * (i * e.to[0] + o * e.to[1])), n = e.by * e.by * t;
			u += n, d += n * e.bright, f += e.by / (1 - e.by) * t;
		}
		let p = u ? f / (1 + f) * (d / u - s) : 0;
		return ae * (l * (c < 1e-6 ? 0 : P(M, e, t) - s) + (1 - l) * p) / P(N, i, o);
	}), s = Math.round(D * n / 360), c = Array.from({ length: 2 * s + 1 }, (e, t) => t - s), l = c.map((e) => 1 + Math.cos(Math.PI * e / (s + 1))), u = l.reduce((e, t) => e + t, 0), d = o;
	for (let t = 0; t < O; t++) {
		let t = se(e, d, r);
		if (Math.min(...t) === 1) break;
		let i = t.map((e, r) => Math.min(...c.map((e) => t[(r + e + n) % n])));
		d = d.map((e, t) => e * c.reduce((e, r, a) => e + l[a] * i[(t + r + n) % n], 0) / u);
	}
	return d;
}
function se(e, t, n) {
	let r = e.length;
	return t.map((i, a) => {
		let [o, s] = [e[a], e[(a + 1) % r]], [c, l, u] = [
			(s[0] - o[0]) / n,
			(s[1] - o[1]) / n,
			(t[(a + 1) % r] - i) / n
		], d = (e) => F([
			o[0],
			o[1],
			i * e
		], [
			c,
			l,
			u * e
		]) <= ne;
		if (d(1)) return 1;
		let [f, p] = [0, 1];
		for (let e = 0; e < 7; e++) {
			let e = (f + p) / 2;
			d(e) ? f = e : p = e;
		}
		return f;
	});
}
var ce = 24, I = (e) => Math.min(1, Math.max(-1, e)), L = (e, t) => Math.abs(n(e.hue - t.hue));
function le(e, t) {
	return e.map((n, r) => {
		if (r === t) return n;
		let i = Math.min(1, Math.max(0, (L(n, e[t]) - 12) / 6));
		return i === 1 ? n : {
			...n,
			grip: n.grip * i
		};
	});
}
var ue = (e, t) => e.map((e) => e.grip === 1 ? e : {
	...e,
	grip: Math.min(1, e.grip + t / ce)
});
function de(e, t) {
	let n = e.filter((n, r) => r === t || L(n, e[t]) >= 12);
	return {
		anchors: n.map((e) => e.grip === 1 ? e : {
			...e,
			grip: 1
		}),
		moving: n.indexOf(e[t])
	};
}
function fe(e, t, n, i) {
	let a = e[t], o = {
		...a,
		weight: I(a.weight + n / 100),
		hue: r(a.hue + i),
		grip: 1
	}, s = i !== 0 && e.some((e, n) => n !== t && L(e, o) < 12 && L(e, o) < L(e, a));
	return e.map((e, n) => n === t ? s ? {
		...o,
		hue: a.hue
	} : o : {
		...e,
		grip: 1
	});
}
var R = 40, pe = 24, z = (e, t) => ({
	home: e,
	hue: e,
	amount: 0,
	reach: R,
	keep: t
});
function B(t) {
	let r = [];
	return t.forEach(({ home: i, hue: a }, o) => {
		let s = n(a - i);
		if (!s) return;
		let c = .55 * (1 - Math.exp(-Math.abs(s) / 14)) + .45 * Math.min(1, Math.abs(s) / 150), l = Math.asin(Math.max(-1, Math.min(1, (1 - c) / c * Math.sin(s * e)))) / e, u = t.flatMap((e, t) => t < o ? [z(e.hue, e.grip)] : t > o && Math.abs(n(e.home - i)) >= pe ? [z(e.home, e.grip)] : []);
		r.push([{
			home: i,
			hue: a + l,
			amount: c,
			reach: R
		}, ...u]);
	}), t.some((e) => e.weight) && r.push(t.flatMap(({ hue: e, weight: t, grip: n }) => {
		let r = t * n, i = {
			home: e,
			hue: e,
			amount: r,
			reach: R,
			keep: n
		};
		return r > 0 ? [i, {
			hue: e,
			amount: r
		}] : [i];
	})), r;
}
function me(e) {
	let t = B(e).map(te);
	return (e) => {
		let [n, r] = e, i = 1;
		for (let e of t) {
			[n, r] = T([n, r], e);
			let t = Math.hypot(n, r);
			if (t < 1e-9) return [0, 0];
			[n, r, i] = [
				n / t,
				r / t,
				i * t
			];
		}
		return [n * i, r * i];
	};
}
function he(t) {
	let n = me(t.slice(0, 8).filter((e) => e.grip > 0)), r = E(n), i = Array.from({ length: 360 }, (t, n) => [Math.cos(n * e), Math.sin(n * e)]), a = i.map((e) => {
		let [t, i] = n(e), a = 1 + r * (1 - Math.min(1, Math.hypot(t, i)));
		return [a * t, a * i];
	});
	if (ge(a) <= 1.95) return a;
	let o = a.map(([e, t], n) => [e - i[n][0], t - i[n][1]]), [s, c] = [.5, 70];
	for (let e = 0; e < 8; e++) {
		let e = (s + c) / 2;
		ge(V(i, o, e)) <= 1.95 ? c = e : s = e;
	}
	return V(i, o, c);
}
function ge(t) {
	let n = 2 * Math.sin(e / 2);
	return t.reduce((e, r, i) => {
		let a = t[(i + 1) % 360];
		return Math.max(e, Math.hypot(a[0] - r[0], a[1] - r[1]) / n);
	}, 0);
}
function V(e, t, n) {
	let r = Math.min(180, Math.ceil(n * 2.5)), i = Array.from({ length: r + 1 }, (e, t) => Math.exp(-((t / n) ** 2))), a = i.reduce((e, t, n) => e + (n ? 2 * t : t), 0);
	return e.map((e, n) => {
		let [o, s] = [t[n][0] * i[0], t[n][1] * i[0]];
		for (let e = 1; e <= r; e++) {
			let r = t[(n + e) % 360], a = t[(n - e + 360) % 360];
			o += i[e] * (r[0] + a[0]), s += i[e] * (r[1] + a[1]);
		}
		return [e[0] + o / a, e[1] + s / a];
	});
}
var _e = 1e-5;
function H(e) {
	let t = he(e), n = oe(t, e), r = (e, t) => {
		let n = Math.floor(t);
		return e(n % 360) + (t - n) * (e((n + 1) % 360) - e(n % 360));
	};
	return ve(Array.from({ length: 96 }, (e, i) => {
		let a = i * 3.75;
		return [
			r((e) => t[e][0], a),
			r((e) => t[e][1], a),
			r((e) => n[e], a)
		];
	}));
}
function ve(e) {
	let t = e.length, n = Float64Array.from(e.flat());
	for (let r = 0; r < 24; r++) {
		let r = new Float64Array(n.length);
		for (let i = 0; i < t; i++) for (let a = 0; a < 3; a++) r[3 * i + a] = (6 * e[i][a] - n[3 * ((i + 1) % t) + a] - n[3 * ((i - 1 + t) % t) + a]) / 4;
		n = r;
	}
	return n;
}
function ye(e, t) {
	let n = (t / (2 * Math.PI) % 1 + 1) * 96, r = Math.floor(n), i = n - r, a = [
		(1 - i) ** 3,
		3 * i ** 3 - 6 * i * i + 4,
		-3 * i ** 3 + 3 * i * i + 3 * i + 1,
		i ** 3
	], o = (t) => a.reduce((n, i, a) => n + i * e[3 * ((r + a - 1 + 96) % 96) + t], 0) / 6;
	return [
		o(0),
		o(1),
		o(2)
	];
}
var be = H([]), xe = (e) => e.some((e, t) => Math.abs(e - be[t]) > _e), U = .7, Se = 5e-4, Ce = .3, W = /* @__PURE__ */ new Map();
function we(e) {
	let t = JSON.stringify(e), n = W.get(t);
	if (n) return n;
	let r = H(e);
	return W.set(t, r), W.size > 8 && W.delete(W.keys().next().value), r;
}
//#endregion
//#region src/hues.ts
var Te = .13, Ee = .25, De = 3, Oe = .68, ke = (e) => .2126 * o(e[0]) + .7152 * o(e[1]) + .0722 * o(e[2]);
function Ae(e) {
	let t = /^#([0-9a-f]{6})/i.exec(e.trim());
	if (t) return [
		0,
		2,
		4
	].map((e) => parseInt(t[1].slice(e, e + 2), 16) / 255);
	let n = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(e.trim());
	return n ? n.slice(1, 4).map((e) => Number(e) / 255) : [
		.4,
		.4,
		.4
	];
}
function je(e) {
	let t = ke(Ae(e)), n = (e) => Math.min(...Array.from({ length: 24 }, (n, r) => {
		let i = ke(Me(r * 15, e, 1));
		return (Math.max(i, t) + .05) / (Math.min(i, t) + .05);
	})), r = Array.from({ length: 24 }, (e, t) => .44 + t * .02).map((e) => ({
		L: e,
		contrast: n(e)
	}));
	return (r.filter((e) => e.contrast >= De).sort((e, t) => Math.abs(e.L - Oe) - Math.abs(t.L - Oe))[0] ?? r.sort((e, t) => t.contrast - e.contrast)[0]).L;
}
var Me = (e, t, n) => {
	let [r, a] = i(e), o = Te * (Ee + .75 * n);
	return g([
		t,
		r * o,
		a * o
	]);
}, Ne = (e, t, n) => `rgb(${Me(e, t, n).map((e) => Math.round(e * 255)).join(", ")})`, Pe = [
	[15, "Red"],
	[55, "Orange"],
	[90, "Yellow"],
	[105, "Lime"],
	[140, "Green"],
	[195, "Cyan"],
	[250, "Blue"],
	[280, "Purple"],
	[330, "Magenta"],
	[360, "Red"]
], Fe = (e) => (Pe.find(([t]) => e < t) ?? Pe[0])[1], Ie = (e) => {
	let t = Math.round(e * 100);
	return t > 0 ? `+${t}` : String(t);
}, Le = (e) => Math.round(e) % 360, Re = (e) => `${Fe(e.hue)} · hue ${Le(e.hue)}° · weight ${Ie(e.weight)}`, G = 127.5, ze = 32, Be = 14, Ve = (e) => Math.exp(-((n(e) / ze) ** 2));
function He(e) {
	let t = e.filter((e) => e.grip === 1), n = Ue(t);
	for (let r of e) {
		if (r.grip <= 0 || r.grip >= 1) continue;
		let e = Ue([...t, r]);
		n = n.map((t, n) => t + (e[n] - t) * r.grip);
	}
	return n;
}
function Ue(e) {
	let t = We(e.map((t, n) => e.map((e, r) => Ve(t.hue - e.hue) + (n === r ? .002 : 0))), e.map((e) => e.weight));
	return Array.from({ length: 180 }, (n, r) => I(t.reduce((t, n, i) => t + n * Ve(r * 360 / 180 - e[i].hue), 0)));
}
function We(e, t) {
	let n = t.length, r = e.map((e, n) => [...e, t[n]]);
	for (let e = 0; e < n; e++) {
		let t = e;
		for (let i = e + 1; i < n; i++) Math.abs(r[i][e]) > Math.abs(r[t][e]) && (t = i);
		[r[e], r[t]] = [r[t], r[e]];
		for (let t = 0; t < n; t++) {
			if (t === e) continue;
			let i = r[t][e] / r[e][e];
			for (let a = e; a <= n; a++) r[t][a] -= i * r[e][a];
		}
	}
	return r.map((e, t) => e[n] / e[t]);
}
function Ge(e, t) {
	let n = r(t) / 360 * e.length, i = Math.floor(n) % e.length;
	return e[i] + (n - Math.floor(n)) * (e[(i + 1) % e.length] - e[i]);
}
function K(t, n) {
	let r = 70 + 48 * n;
	return [r * Math.cos(t * e), r * Math.sin(t * e)];
}
function Ke([t, n], i) {
	let a = Math.hypot(t, n);
	return {
		hue: a > Be ? r(Math.atan2(n, t) / e) : i,
		weight: I((a - 70) / 48)
	};
}
//#endregion
//#region src/params.ts
var qe = "colour-pull", Je = `${qe}.pull`, q = {
	count: `${Je}.count`,
	anchors: `${Je}.anchors`
}, Ye = Object.values(q), Xe = { [q.count]: 0 }, J = (e) => typeof e == "number" && Number.isFinite(e);
function Ze(e, t) {
	if (!J(e) || !Array.isArray(t)) return [];
	let n = [];
	for (let i = 0; i < Math.min(8, Math.round(e)); i++) {
		let [e, a, o, s] = t.slice(i * 4, (i + 1) * 4);
		J(e) && J(a) && J(o) && J(s) && n.push({
			home: r(e),
			hue: r(a),
			weight: I(o),
			grip: Math.min(1, Math.max(0, s))
		});
	}
	return n;
}
var Qe = (e) => Ze(e[q.count], e[q.anchors]);
function $e(e) {
	if (!e.length) return {
		[q.count]: void 0,
		[q.anchors]: void 0
	};
	let t = Array(32).fill(0);
	return e.forEach((e, n) => [
		e.home,
		e.hue,
		e.weight,
		e.grip
	].forEach((e, r) => t[n * 4 + r] = e)), {
		[q.count]: e.length,
		[q.anchors]: t
	};
}
var et = 2, tt = 5e4;
function nt(e) {
	let t = /* @__PURE__ */ new Float32Array(180), n = e.length / 4, r = 4 * Math.max(1, Math.round(n / tt));
	for (let n = 0; n < e.length; n += r) {
		let [, r, i] = m(e[n] / 255, e[n + 1] / 255, e[n + 2] / 255), o = Math.hypot(r, i);
		o > .012 && (t[Math.floor(a(r, i) / et) % 180] += o);
	}
	return t;
}
function rt(n, r) {
	let i = /* @__PURE__ */ new Float32Array(180);
	for (let o = 0; o < 180; o++) {
		if (!n[o]) continue;
		let [s, c] = ye(r, ((o + .5) * et + t) * e), l = a(s, c) / et - .5, u = Math.floor(l), d = n[o] * Math.hypot(s, c);
		i[(u + 180) % 180] += d * (1 - l + u), i[(u + 1 + 180) % 180] += d * (l - u);
	}
	return i;
}
function it(e) {
	return e.map((t, n) => {
		let [r, i] = [0, 0];
		for (let t = -16; t <= 16; t++) {
			let a = Math.exp(-((t / 6) ** 2));
			r += a * e[(n + t + 360) % 180], i += a;
		}
		return r / i;
	});
}
function at(e, t) {
	let n = Math.max(...it(e));
	return n ? Array.from(it(rt(e, t)), (e) => {
		let t = Math.min(1, Math.sqrt(e / n) / .55);
		return t * t * (3 - 2 * t);
	}) : Array(180).fill(0);
}
//#endregion
//#region src/rt.ts
var Y, X;
function ot(e) {
	X = e, Y = e.react;
}
var st = 0;
function Z() {
	st && (cancelAnimationFrame(st), st = 0, X.develop.setViewValues(null, ct));
}
var ct;
function lt(e, t, n) {
	Z();
	let r = t.map((t) => e.find((e) => e.home === t.home && e.hue === t.hue)?.grip ?? 1);
	if (r.every((e) => e === 1) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
	ct = n === null ? void 0 : { maskId: n };
	let i = performance.now(), a = () => {
		let e = Math.min(1, (performance.now() - i) / 180);
		if (e === 1) return Z();
		let n = 1 - (1 - e) ** 3;
		X.develop.setViewValues($e(t.map((e, t) => ({
			...e,
			grip: r[t] + (1 - r[t]) * n
		}))), ct), st = requestAnimationFrame(a);
	};
	a();
}
//#endregion
//#region src/Ring.tsx
var ut = 13, dt = .25, ft = 3, pt = 300, mt = 12, ht = 320, gt = (e, t) => ({
	home: e,
	hue: e,
	weight: Ge(t, e),
	grip: 0
});
function _t(e, t, n) {
	return t ? "index" in t ? e[t.index] ?? null : gt(t.placed, n) : null;
}
function vt(e, t, i) {
	let a = (e) => Math.abs(n(e - i)) < 12, o = e.findIndex((e) => a(e.hue));
	if (o >= 0) return { index: o };
	let s = t.find(a);
	return s === void 0 ? e.length + t.length < 8 ? { placed: r(i) } : null : { placed: s };
}
var yt = (e) => e.map(([e, t], n) => `${n ? "L" : "M"}${e.toFixed(2)} ${t.toFixed(2)}`).join("");
function bt(e, t) {
	let { useLayoutEffect: n, useRef: r, useState: i } = Y, [a, o] = i(null), s = r(e);
	return n(() => {
		let n = s.current;
		if (t() || n.every((t, n) => Math.abs(t - e[n]) * 48 < .5) || matchMedia("(prefers-reduced-motion: reduce)").matches) {
			s.current = e, o(null);
			return;
		}
		let r = performance.now(), i = 0, a = () => {
			let t = Math.min(1, (performance.now() - r) / 180), c = 1 - (1 - t) ** 3;
			s.current = e.map((e, t) => n[t] + (e - n[t]) * c), o(t < 1 ? s.current : null), t < 1 && (i = requestAnimationFrame(a));
		};
		return a(), () => cancelAnimationFrame(i);
	}, [e]), a ?? e;
}
function xt({ anchors: t, live: n, placed: i, onPlace: a, had: o, chosen: s, onChoose: c, onChange: l, onSettle: u, onCommit: d }) {
	let { useEffect: f, useMemo: p, useRef: m, useState: h } = Y, { ColourMark: g, tokens: _, useResolvedTokens: v } = X.ui, y = X.i18n.useT(), b = v(), x = JSON.stringify(t), S = we(t), C = p(() => He(t), [x]), ee = p(() => o ? at(o, S) : null, [o, S]), te = p(() => je(b.surface1), [b.surface1]), w = m(null), T = m(null), E = bt(C, () => w.current !== null || T.current !== null), [ne, re] = h(null), [ie, ae] = h(!1), D = m(null), O = _t(t, s, E), k = m({
		chosen: s,
		placed: i
	});
	k.current = {
		chosen: s,
		placed: i
	};
	let A = (e) => {
		k.current.chosen = e, c(e), e && "placed" in e && !k.current.placed.includes(e.placed) && j([...k.current.placed, e.placed]);
	}, j = (e) => {
		k.current.placed = e, a(e);
	}, M = (e) => {
		let t = D.current.getBoundingClientRect(), n = 2 * G / t.width;
		return [(e.clientX - t.left) * n - G, (e.clientY - t.top) * n - G];
	}, N = ([e, t]) => Math.hypot(e, t) < G, P = ([t, n]) => r(Math.atan2(n, t) / e), F = ([e, n]) => {
		let r = null;
		for (let [i, a] of t.entries()) {
			let [t, o] = K(a.hue, a.weight), s = Math.hypot(e - t, n - o);
			s < ut && (!r || s < r.far) && (r = {
				index: i,
				far: s
			});
		}
		return r && { index: r.index };
	}, oe = (e) => {
		let t = n(), r = He(t), i = k.current.placed;
		return {
			list: [...t, ...i.map((e) => gt(e, r))],
			index: "index" in e ? e.index : t.length + i.indexOf(e.placed)
		};
	}, se = (e) => {
		if (e.button !== 0) return;
		let t = M(e), r = N(t) ? F(t) ?? vt(n(), k.current.placed, P(t)) : null;
		if (Z(), A(r), !r) return;
		let { list: i, index: a } = oe(r);
		e.currentTarget.setPointerCapture?.(e.pointerId), w.current = {
			anchors: i,
			index: a,
			at: K(i[a].hue, i[a].weight),
			from: t,
			last: t,
			moved: !1
		}, ae(!0), re(null);
	}, ce = (t) => {
		let n = M(t), r = w.current;
		if (!r) {
			re(N(n) && !F(n) ? P(n) : null);
			return;
		}
		if (!r.moved && Math.hypot(n[0] - r.from[0], n[1] - r.from[1]) < ft) return;
		let i = t.shiftKey ? dt : 1, [a, o] = [(n[0] - r.last[0]) * i, (n[1] - r.last[1]) * i];
		r.last = n, r.at = [r.at[0] + a, r.at[1] + o];
		let s = r.anchors[r.index];
		if (t.ctrlKey || t.metaKey) {
			let [t, n] = [Math.cos(s.hue * e), Math.sin(s.hue * e)], i = Math.max(0, r.at[0] * t + r.at[1] * n);
			r.at = [i * t, i * n];
		}
		let c = !r.moved;
		r.moved = !0, r.anchors[r.index] = {
			...s,
			...Ke(r.at, s.hue)
		}, r.anchors = ue(r.anchors, Math.hypot(a, o)), l(le(r.anchors, r.index)), c && (j([]), A({ index: r.index }));
	}, I = () => {
		let e = w.current;
		if (e) {
			if (e.moved) {
				let t = de(e.anchors, e.index);
				u(le(e.anchors, e.index), t.anchors), l(t.anchors), A({ index: t.moving }), d("anchor", Re(t.anchors[t.moving]));
			}
			w.current = null, ae(!1);
		}
	}, L = (e) => {
		let t = n(), r = t[e];
		r && (l(t.filter((t, n) => n !== e)), A(null), d("remove anchor", Re(r)));
	}, R = (e) => {
		j(k.current.placed.filter((t) => t !== e)), A(null);
	}, pe = (e) => {
		let t = M(e), r = F(t);
		if (r && "index" in r) return L(r.index);
		let i = vt(n(), k.current.placed, P(t));
		N(t) && i && "placed" in i && k.current.placed.includes(i.placed) && R(i.placed);
	}, z = (e, t) => {
		let n = k.current.chosen;
		if (!n || w.current) return;
		let { list: r, index: i } = oe(n);
		if (!r[i]) return;
		let a = fe(r, i, e, t);
		T.current = JSON.stringify(a), r.some((e) => e.grip < 1) ? u(a.map((e, t) => ({
			...e,
			grip: r[t].grip
		})), a) : Z(), l(a), j([]), A({ index: i });
	}, B = () => {
		let e = T.current;
		T.current = null;
		let [t, r] = [n(), k.current.chosen];
		if (e === null || JSON.stringify(t) !== e) return;
		let i = r && "index" in r ? t[r.index] : null;
		i && d("anchor", Re(i));
	}, me = (e) => {
		let t = e.shiftKey ? 10 : 1, r = {
			ArrowUp: [t, 0],
			ArrowDown: [-t, 0],
			ArrowRight: [0, t],
			ArrowLeft: [0, -t]
		}[e.key], [i, a] = [n(), k.current.chosen];
		if (r) a ? z(r[0], r[1]) : A(i.length ? { index: 0 } : { placed: 0 });
		else if (e.key === "Enter" && i.length) A({ index: a && "index" in a ? (a.index + 1) % i.length : 0 });
		else if ((e.key === "Delete" || e.key === "Backspace") && a) "index" in a ? L(a.index) : R(a.placed);
		else return;
		e.preventDefault();
	}, he = m({
		step: z,
		commitSteps: B
	});
	he.current = {
		step: z,
		commitSteps: B
	}, f(() => {
		let e = D.current;
		if (!e) return;
		let t = null, n = () => {
			t = null, he.current.commitSteps();
		}, r = (e) => {
			let r = e.deltaY || e.deltaX;
			e.shiftKey && r && (e.preventDefault(), he.current.step(-2 * Math.sign(r), 0), t !== null && clearTimeout(t), t = setTimeout(n, pt));
		};
		return e.addEventListener("wheel", r, { passive: !1 }), () => {
			e.removeEventListener("wheel", r), t !== null && (clearTimeout(t), n());
		};
	}, []);
	let ge = (e) => K(e, Ge(E, e)), V = p(() => Array.from({ length: 180 }, (e, t) => K(t * 360 / 180, E[t])), [E]), _e = (e) => `${100 * (e + G) / (2 * G)}%`, H = [...t.map((e, t) => ({
		a: e,
		on: s !== null && "index" in s && s.index === t
	})), ...i.map((e) => ({
		a: gt(e, E),
		on: s !== null && "placed" in s && s.placed === e
	}))];
	return /* @__PURE__ */ Y.createElement("div", {
		ref: D,
		role: "slider",
		tabIndex: 0,
		"aria-label": y("Colour circle"),
		"aria-valuemin": -100,
		"aria-valuemax": 100,
		"aria-valuenow": O ? Math.round(O.weight * 100) : 0,
		"aria-valuetext": O ? `${y(Fe(O.hue))}, ${y("hue {hue}° · weight {weight}", {
			hue: Le(O.hue),
			weight: Ie(O.weight)
		})}` : y("No anchor chosen"),
		"data-keyboard-capture": "",
		title: y("Drag the outline out to gather colours toward a hue, in to take it away, or round to turn it. Click it to put an anchor that keeps its colour while you move others. Ctrl keeps the hue, Shift moves finely, and a double-click removes an anchor."),
		style: {
			position: "relative",
			width: "100%",
			maxWidth: ht,
			aspectRatio: "1",
			margin: "0 auto",
			borderRadius: "50%",
			touchAction: "none",
			userSelect: "none",
			cursor: X.cursors.resolve(ie ? "panning" : "pan")
		},
		onPointerDown: se,
		onPointerMove: ce,
		onPointerUp: I,
		onPointerCancel: I,
		onPointerLeave: () => re(null),
		onDoubleClick: pe,
		onKeyDown: me,
		onKeyUp: (e) => {
			e.key.startsWith("Arrow") && B();
		},
		onBlur: B
	}, /* @__PURE__ */ Y.createElement("svg", {
		viewBox: `${-G} ${-G} ${2 * G} ${2 * G}`,
		width: "100%",
		height: "100%",
		"aria-hidden": "true",
		style: {
			display: "block",
			overflow: "visible"
		}
	}, /* @__PURE__ */ Y.createElement("path", {
		d: `${yt(V)}Z`,
		fill: _.textPrimary,
		fillOpacity: .07
	}), H.length > 0 && /* @__PURE__ */ Y.createElement("circle", {
		r: 70,
		fill: "none",
		stroke: _.surface4
	}), H.map(({ a: e }, t) => {
		let [n, r] = K(e.hue, e.weight);
		return /* @__PURE__ */ Y.createElement("line", {
			key: t,
			x2: n,
			y2: r,
			stroke: _.textMuted
		});
	}), V.map((e, t) => {
		let n = V[(t + 1) % 180], r = (t + .5) * 360 / 180;
		return /* @__PURE__ */ Y.createElement("path", {
			key: t,
			d: yt([e, n]),
			stroke: Ne(r, te, ee?.[Math.floor(r * 180 / 360)] ?? 0),
			strokeWidth: 3,
			strokeLinecap: "round"
		});
	}), ne !== null && !ie && /* @__PURE__ */ Y.createElement("circle", {
		cx: ge(ne)[0],
		cy: ge(ne)[1],
		r: 3.5,
		fill: _.textPrimary,
		stroke: _.surface1,
		strokeWidth: 2
	})), H.map(({ a: e, on: t }, n) => {
		let [r, i] = K(e.hue, e.weight);
		return /* @__PURE__ */ Y.createElement("span", {
			key: n,
			"data-anchor": t ? "chosen" : "",
			style: {
				position: "absolute",
				left: _e(r),
				top: _e(i),
				transform: "translate(-50%, -50%)",
				display: "flex",
				padding: 2,
				borderRadius: "50%",
				background: _.surface1,
				pointerEvents: "none"
			}
		}, /* @__PURE__ */ Y.createElement(g, {
			colour: Ne(e.hue, te, 1),
			filled: t,
			size: mt
		}));
	}));
}
//#endregion
//#region src/sampler.ts
var St = 256, Ct = 200, wt = null, Q = /* @__PURE__ */ new Set(), Tt = null;
function Et(e) {
	wt = e;
	for (let t of Q) t(e);
}
function Dt(e) {
	return Q.add(e), e(wt), Tt ??= jt(), () => {
		Q.delete(e), !Q.size && (Tt?.(), Tt = null, wt = null);
	};
}
var Ot = `${qe}.`;
function kt(e, t) {
	if (e === t) return !1;
	for (let n of /* @__PURE__ */ new Set([...Object.keys(e), ...Object.keys(t)])) if (!n.startsWith(Ot) && e[n] !== t[n]) return !0;
	return !1;
}
function At(e) {
	if (e.width < 2 || e.height < 2) return null;
	let t = Math.min(1, St / Math.max(e.width, e.height)), [n, r] = [Math.max(1, Math.round(e.width * t)), Math.max(1, Math.round(e.height * t))], i = new OffscreenCanvas(n, r).getContext("2d", { willReadFrequently: !0 });
	return i ? (i.drawImage(e, 0, 0, n, r), i.getImageData(0, 0, n, r).data) : null;
}
function jt() {
	let e = X.stores.useDevelopStore, t = !1, n = !1, r = !1, i = !1, a = null, o = async () => {
		a = null;
		let n = e.getState();
		if (!t && n.photoId) {
			if (i) r = !0;
			else {
				i = !0;
				try {
					let r = await X.develop.captureFrame(n.previewParams ?? n.params, { paramBag: { ...Xe } }), i = t ? null : At(r);
					r.close?.(), i && !t && e.getState().photoId === n.photoId && Et(nt(i));
				} catch {} finally {
					i = !1, r && s(), r = !1;
				}
			}
		}
	}, s = () => {
		a === null && !t && (a = setTimeout(() => void o(), Ct));
	}, c = e.subscribe((e, t) => {
		e.photoId !== t.photoId && Et(null), e.params !== t.params || e.previewParams !== t.previewParams || kt(e.paramBag, t.paramBag) || e.photoId !== t.photoId ? n = !1 : e.paramBag !== t.paramBag && (n = !0), e.histogram !== t.histogram && e.photoId && (n ? n = !1 : s());
	});
	return e.getState().histogram && s(), () => {
		t = !0, c(), a !== null && clearTimeout(a);
	};
}
//#endregion
//#region src/Panel.tsx
function Mt() {
	let { useEffect: e, useState: t } = Y, [n, r] = t(null);
	return e(() => Dt(r), []), n;
}
function Nt(e) {
	let { useEffect: t, useRef: n } = Y, r = n(null), i = X.develop.usePickDragHeld(), a = n(e);
	a.current = e, i || (r.current = null);
	let o = () => {
		r.current && X.develop.setPickDrag(null), r.current = null;
	};
	t(() => o, []);
	let s = async (e, t) => {
		let n = await X.develop.sampleView(t).catch(() => null);
		n && r.current === e && (o(), a.current(n));
	};
	return {
		picking: i && r.current !== null,
		toggle: () => {
			if (r.current) return o();
			let e = { onPress: (t) => void s(e, t) };
			r.current = e, X.develop.setPickDrag(e);
		}
	};
}
function Pt() {
	let { useEffect: e, useMemo: t, useState: n } = Y, { Button: r, Row: i, Stack: o, Text: s, notify: c } = X.ui, { PickerIcon: l } = X.components, u = X.i18n.useT(), d = X.develop.useParamScope(), f = X.stores.useDevelopStore((e) => e.photoId), p = X.stores.useDevelopStore((e) => e.paramBag), h = d.maskId !== null, g = Mt(), [_, v] = n(null), [y, b] = n([]);
	e(() => (v(null), b([]), Z), [f, d.maskId]);
	let x = () => Qe(d.getParams()), S = x(), C = h ? we(Qe(p)) : null, ee = t(() => g && C ? rt(g, C) : g, [g, C]), { picking: te, toggle: w } = Nt((e) => {
		let [, t, n] = m(...e);
		if (Math.hypot(t, n) <= .012) {
			c({
				message: u("That colour is too close to grey to have a hue."),
				tone: "info"
			});
			return;
		}
		let r = vt(x(), y, a(t, n));
		r ? (v(r), "placed" in r && !y.includes(r.placed) && b([...y, r.placed])) : c({
			message: u("The circle holds eight anchors. Double-click one to remove it."),
			tone: "info"
		});
	}), T = _t(S, _, He(S));
	return /* @__PURE__ */ Y.createElement(o, {
		gap: 6,
		style: h ? void 0 : { padding: 12 }
	}, /* @__PURE__ */ Y.createElement("div", { style: { position: "relative" } }, /* @__PURE__ */ Y.createElement(xt, {
		key: `${f} ${d.maskId}`,
		anchors: S,
		live: x,
		placed: y,
		onPlace: b,
		onSettle: (e, t) => lt(e, t, d.maskId),
		had: ee,
		chosen: _,
		onChoose: v,
		onChange: (e) => d.setParams($e(e)),
		onCommit: (e, t) => d.commit(`Colour Pull ${e}`, { detail: t })
	}), /* @__PURE__ */ Y.createElement("div", { style: {
		position: "absolute",
		top: 0,
		right: 0
	} }, /* @__PURE__ */ Y.createElement(r, {
		variant: "ghost",
		size: "sm",
		active: te,
		"aria-label": u("Picker"),
		title: u("Click a colour on the photo to choose it on the circle"),
		onClick: w
	}, /* @__PURE__ */ Y.createElement(l, null)))), /* @__PURE__ */ Y.createElement(i, {
		justify: "space-between",
		style: { minHeight: 18 }
	}, /* @__PURE__ */ Y.createElement(s, { tone: "secondary" }, T ? u(Fe(T.hue)) : ""), /* @__PURE__ */ Y.createElement(s, null, T ? u("hue {hue}° · weight {weight}", {
		hue: Le(T.hue),
		weight: Ie(T.weight)
	}) : "")));
}
//#endregion
//#region src/stage.ts
var $ = (e) => {
	let t = e.toPrecision(10);
	return /[.e]/.test(t) ? t : `${t}.0`;
}, Ft = (e, t) => `vec3(${e.map((e) => `dot(${t}, vec3(${e.map($).join(", ")}))`).join(", ")})`, It = `
vec3 cpToLinear(vec3 v) { return mix(v / 12.92, pow((v + 0.055) / 1.055, vec3(2.4)), step(0.04045, v)); }
vec3 cpToDisplay(vec3 v) { return mix(v * 12.92, 1.055 * pow(max(v, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, v)); }
vec3 cpToLab(vec3 rgb) {
  vec3 cones = pow(max(${Ft(c, "rgb")}, 0.0), vec3(1.0 / 3.0));
  return ${Ft(l, "cones")};
}
vec3 cpFromLab(vec3 lab) {
  vec3 cones = ${Ft(u, "lab")};
  cones = cones * cones * cones;
  return ${Ft(d, "cones")};
}
bool cpFits(vec3 rgb) { return all(greaterThanEqual(rgb, vec3(${$(-Se)}))) && all(lessThanEqual(rgb, vec3(${$(1 + Se)}))); }
vec3 cpStep(int i) {
  int n = i < 0 ? i + 96 : (i >= 96 ? i - 96 : i);
  return n < 48 ? near[n] : far[n - 48];
}
// Where a direction goes (x, y) and how its brightness moves (z).
vec3 cpSend(vec2 plane) {
  float x = fract(atan(plane.y, plane.x) / ${$(2 * Math.PI)} + 1.0) * ${$(96)};
  int i = int(x);
  float t = x - floor(x);
  float s = 1.0 - t;
  vec4 w = vec4(s * s * s, 3.0 * t * t * t - 6.0 * t * t + 4.0, -3.0 * t * t * t + 3.0 * t * t + 3.0 * t + 1.0, t * t * t) / 6.0;
  return w.x * cpStep(i - 1) + w.y * cpStep(i) + w.z * cpStep(i + 1) + w.w * cpStep(i + 2);
}
float cpLit(float bright, float strength, float by) {
  float g = strength * strength / (strength + ${$(re)});
  float q = g / ${$(ie)};
  float l = clamp(bright, 0.0, 1.0);
  return bright + by * g / pow(1.0 + q * q * q * q, 0.25) * (by < 0.0 ? l * (2.0 - l) : 4.0 * l * (1.0 - l));
}
// A colour brighter than the screen shows is changed at its own hue, scaled into
// range and back, so its headroom stays and it still takes the new hue. What a
// colour has below zero, outside sRGB, belongs to its old hue and goes as it moves.
vec3 cpPull(vec3 seen) {
  vec3 below = min(seen, 0.0);
  vec3 light = cpToLinear(seen - below);
  float over = max(1.0, max(light.r, max(light.g, light.b)));
  vec3 lab = cpToLab(light / over);
  float strength = length(lab.yz);
  if (strength < 1e-5) return seen;
  vec3 to = cpSend(lab.yz);
  vec2 plane = strength * to.xy;
  float bright = cpLit(lab.x, strength, to.z);
  // How far this colour could go before the screen runs out, then ease into it.
  float lo = 0.0;
  float hi = 4.0;
  for (int k = 0; k < 12; k++) {
    float mid = 0.5 * (lo + hi);
    if (cpFits(cpFromLab(vec3(bright, plane * mid)))) lo = mid; else hi = mid;
  }
  float used = 1.0 / max(lo, 1e-3);
  float eased = used < ${$(U)} ? used : ${$(U)} + ${$(1 - U)} * tanh((used - ${$(U)}) / ${$(1 - U)});
  float moved = smoothstep(0.0, ${$(Ce)}, length(plane - lab.yz) / strength);
  vec3 result = cpFromLab(vec3(bright, plane * min(lo, mix(1.0, eased / used, moved))));
  return below * (1.0 - moved) + cpToDisplay(over * clamp(result, 0.0, 1.0));
}
`, Lt = "\n{\n  if (on > 0.5) c = cpPull(c);\n}\n", Rt = (e) => ({
	key: e,
	glslType: "vec3",
	length: 48,
	default: Array(144).fill(0),
	derived: !0
}), zt = [
	{
		key: "count",
		glslType: "float",
		default: 0,
		range: {
			min: 0,
			max: 8,
			step: 1
		},
		label: "anchors"
	},
	{
		key: "anchors",
		glslType: "vec4",
		length: 8,
		default: Array(32).fill(0),
		label: "anchor positions"
	},
	{
		key: "on",
		glslType: "float",
		default: 0,
		derived: !0
	},
	Rt("near"),
	Rt("far")
];
function Bt(e) {
	let t = we(Ze(e.count, e.anchors));
	return {
		on: +!!xe(t),
		near: Array.from(t.subarray(0, 144)),
		far: Array.from(t.subarray(144))
	};
}
var Vt = {
	id: Je,
	name: "Colour Pull",
	phase: "display-adjust",
	space: { encoding: "perceptual" },
	glsl: Lt,
	helpers: It,
	uniforms: zt,
	deriveUniforms: Bt,
	dormantWhen: { on: 0 },
	mask: { maskable: !0 },
	presetScope: "global",
	windowSafe: !0
};
//#endregion
//#region src/index.tsx
function Ht() {
	let e = X.stores.useDevelopStore.getState();
	Qe(e.paramBag).length && (e.setDynParams($e([])), e.commitEdit("Colour Pull reset", { detail: "All anchors" }));
}
function Ut(e) {
	ot(e), e.registerProcessingStage(Vt), e.registerPanel({
		id: `${qe}.panel`,
		title: "Colour Pull",
		component: Pt,
		defaultDock: {
			module: "develop",
			direction: "right",
			order: 7,
			width: 280
		},
		modules: ["develop"],
		onReset: Ht,
		mask: {
			component: Pt,
			owns: [...Ye]
		}
	});
}
function Wt() {
	X?.unregisterProcessingStage(Vt.id);
}
//#endregion
export { Ut as activate, Wt as deactivate };

//# sourceMappingURL=index.js.map