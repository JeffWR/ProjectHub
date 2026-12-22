// Small iCalendar (.ics) reader for the Canvas calendar feed. Plain JS with no imports,
// so the calendar-sync edge function (Deno) and the unit tests (Node) share it.

/** Unfold lines (RFC 5545: a line starting with a space or tab continues the last one). */
function unfold(text) {
	return String(text ?? '')
		.replace(/\r\n/g, '\n')
		.replace(/\r/g, '\n')
		.replace(/\n[ \t]/g, '')
		.split('\n');
}

function unescapeText(v) {
	return v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
}

/** Offset (minutes east of UTC) of an IANA zone at a given UTC instant. */
function zoneOffset(tz, utcMs) {
	const f = new Intl.DateTimeFormat('en-US', {
		timeZone: tz,
		hourCycle: 'h23',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit'
	});
	const p = Object.fromEntries(f.formatToParts(new Date(utcMs)).map((x) => [x.type, x.value]));
	const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
	return Math.round((asUtc - utcMs) / 60000);
}

/**
 * Parse an ICS date value. Returns { iso, allDay } or null.
 *   20270108            (VALUE=DATE)        -> all day, midnight in `defaultTz`
 *   20270108T075900Z                        -> UTC
 *   20270108T235900 + TZID=America/Los_Angeles -> that zone's local time
 *   20270108T235900 with no TZID            -> floating, read in `defaultTz`
 */
export function parseIcsDate(value, params = {}, defaultTz = 'America/Los_Angeles') {
	const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(String(value ?? '').trim());
	if (!m) return null;
	const [, y, mo, d, hh, mi, ss, z] = m;
	const allDay = hh === undefined || params.VALUE === 'DATE';
	const wall = Date.UTC(+y, +mo - 1, +d, +(hh ?? 0), +(mi ?? 0), +(ss ?? 0));
	if (z) return { iso: new Date(wall).toISOString(), allDay: false };
	const tz = params.TZID || defaultTz;
	let ms = wall;
	try {
		// two passes so a time near a daylight-saving change lands on the right offset
		ms = wall - zoneOffset(tz, wall) * 60000;
		ms = wall - zoneOffset(tz, ms) * 60000;
	} catch {
		ms = wall; // unknown zone: treat as UTC rather than fail the whole feed
	}
	return { iso: new Date(ms).toISOString(), allDay };
}

/** Parse VEVENTs. Each: { uid, summary, description, location, url, start, end, allDay }. */
export function parseIcs(text, defaultTz = 'America/Los_Angeles') {
	const out = [];
	let ev = null;
	let depth = 0; // ignore nested blocks such as VALARM
	for (const line of unfold(text)) {
		if (line === 'BEGIN:VEVENT') {
			ev = {};
			depth = 0;
			continue;
		}
		if (!ev) continue;
		if (line.startsWith('BEGIN:')) {
			depth++;
			continue;
		}
		if (line.startsWith('END:') && depth > 0) {
			depth--;
			continue;
		}
		if (line === 'END:VEVENT') {
			if (ev.uid && ev.start) {
				if (!ev.end) ev.end = ev.start;
				out.push(ev);
			}
			ev = null;
			continue;
		}
		if (depth > 0) continue;
		const colon = line.indexOf(':');
		if (colon < 0) continue;
		const [name, ...rawParams] = line.slice(0, colon).split(';');
		const value = line.slice(colon + 1);
		const params = Object.fromEntries(
			rawParams.map((p) => {
				const i = p.indexOf('=');
				return [p.slice(0, i).toUpperCase(), p.slice(i + 1).replace(/^"|"$/g, '')];
			})
		);
		switch (name.toUpperCase()) {
			case 'UID':
				ev.uid = value.trim();
				break;
			case 'SUMMARY':
				ev.summary = unescapeText(value).trim();
				break;
			case 'DESCRIPTION':
				ev.description = unescapeText(value).trim();
				break;
			case 'LOCATION':
				ev.location = unescapeText(value).trim();
				break;
			case 'URL':
				ev.url = value.trim();
				break;
			case 'DTSTART': {
				const d = parseIcsDate(value, params, defaultTz);
				if (d) {
					ev.start = d.iso;
					ev.allDay = d.allDay;
				}
				break;
			}
			case 'DTEND': {
				const d = parseIcsDate(value, params, defaultTz);
				if (d) ev.end = d.iso;
				break;
			}
		}
	}
	return out;
}

/** "STATS 120B", "I&C SCI 46", "COMPSCI 121" out of Canvas's "[STATS 120B LEC A: ...]". */
export function courseCode(bracket) {
	const s = String(bracket ?? '').trim();
	const m = /^([A-Z&]+(?:\s[A-Z&]+)*\s\d+[A-Z]*)\b/.exec(s.toUpperCase());
	return (m ? m[1] : s).slice(0, 60) || null;
}

const EXAM = /\b(exam|midterm|final|quiz|test)\b/i;

/**
 * Canvas feed events -> cal_ingest items. Canvas titles end in "[Course name]";
 * assignment UIDs contain "assignment".
 */
export function canvasItems(events) {
	return events.map((e) => {
		const summary = e.summary || 'Untitled';
		const br = /\s*\[([^\]]+)\]\s*$/.exec(summary);
		const title = (br ? summary.slice(0, br.index) : summary).trim() || summary;
		const isAssignment = /assignment/i.test(e.uid);
		return {
			uid: e.uid,
			title,
			start: e.start,
			end: e.end && e.end >= e.start ? e.end : e.start,
			all_day: !!e.allDay,
			kind: EXAM.test(title) ? 'milestone' : isAssignment ? 'deadline' : 'event',
			department: 'academics',
			project_ref: br ? courseCode(br[1]) : null,
			location: e.location || null,
			url: e.url || null
		};
	});
}
