// null excludes the candidate, an empty list confirms the condition, and
// reason IDs keep a surviving candidate unverified.
function scheduleMatch(data, lord, { day1, day2, dlc }) {
  if (!day1 && !day2) return [];

  const listed = Object.entries(lord.nights).some(
    ([first, seconds]) => (!day1 || day1 === first) && (!day2 || seconds.includes(day2))
  );
  if (listed) {
    if (dlc === false && day1 && day2 && lord.dlcObservedNights?.[day1]?.includes(day2)) {
      return ['dlcOnlyObserved'];
    }
    return [];
  }
  if (!lord.incompleteSchedule) return null;
  if (data.dlcDay1.includes(day1) || data.dlcDay2.includes(day2)) return null;
  // The Day 1 reverse lookup explicitly omits Nameless. The two-day table
  // states both that coverage is incomplete and that unlisted pairs exclude it.
  return day1 && day2 ? ['namelessPair'] : [];
}

function eventMatch(data, lord, { day1, day2, event, terrain, dlc }) {
  if (!event) return [];

  const possibleEvents = event === 'unknown' ? Object.keys(data.events) : [event];
  const blockedEvents = data.terrainRules.blockedEvents[terrain] ?? [];
  let reasons = null;

  for (const id of possibleEvents) {
    if (blockedEvents.includes(id)) continue;
    if (lord.events.includes(id)) return [];
    const observation = data.eventExceptions[id]?.[lord.id];
    if (!observation || dlc === false || (terrain && terrain !== 'greatHollow')) continue;

    const gaps = terrain ? [] : ['threatTerrain'];
    const agreesWithObservation = (!day1 || !observation.day1 || day1 === observation.day1) &&
      (!day2 || !observation.day2 || day2 === observation.day2);
    const observedSchedule = scheduleMatch(data, lord, {
      day1: day1 || observation.day1, day2: day2 || observation.day2, dlc
    });
    if (!agreesWithObservation || observedSchedule?.length !== 0) gaps.push('threatReport');
    if (!gaps.length) return [];
    reasons = gaps;
  }
  return reasons;
}

export function findNightlords(data, {
  day1 = '', day2 = '', raid = '', event = '', terrain = '', dlc
} = {}) {
  const candidates = [];
  const unverified = [];
  const unverifiedDetails = {};
  const nonFilteringRaid = data.nonFilteringRaids.includes(raid);

  // The six listed events are mutually exclusive with raids in the same run.
  if (raid && event) return {
    status: 'conflict', candidates, unverified, unverifiedDetails, reason: 'exclusiveEvents'
  };

  const blockedRaid = data.terrainRules.blockedRaids[terrain]?.includes(raid);
  const impossibleDlc = dlc === false && (nonFilteringRaid || terrain === 'greatHollow' ||
    data.dlcDay1.includes(day1) || data.dlcDay2.includes(day2));
  if (blockedRaid || impossibleDlc) return {
    status: 'conflict', candidates, unverified, unverifiedDetails, reason: 'incompatibleContext'
  };
  const excludedNamelessDay1 = data.terrainRules.namelessDay1Exclusions[terrain]?.includes(day1);

  for (const lord of data.nightlords) {
    if (dlc === false && lord.requiresDlc) continue;
    if (excludedNamelessDay1 && lord.id === 'nameless') continue;
    if (raid && !nonFilteringRaid && !lord.raids.includes(raid)) continue;
    const schedule = scheduleMatch(data, lord, { day1, day2, dlc });
    if (!schedule) continue;
    const occurrence = eventMatch(data, lord, { day1, day2, event, terrain, dlc });
    if (!occurrence) continue;

    candidates.push(lord.id);
    const gaps = [...schedule, ...occurrence];
    const reportedSeconds = lord.raidObservations?.[raid]?.[day1];
    if (reportedSeconds && !(day2 ? reportedSeconds.includes(day2) : reportedSeconds.length)) {
      gaps.push(reportedSeconds.length ? 'augurJointReport' : 'augurJointCoverage');
    }
    if (gaps.length) {
      unverified.push(lord.id);
      unverifiedDetails[lord.id] = gaps;
    }
  }

  let status = 'ready';
  if (!(day1 || day2 || raid || event || terrain) && dlc !== false) status = 'initial';
  else if (!candidates.length) status = 'conflict';
  else if (unverified.length) status = 'incomplete';
  else if (candidates.length === 1) status = 'single';

  return { status, candidates, unverified, unverifiedDetails, reason: nonFilteringRaid ? 'nonFilteringRaid' : '' };
}

export function dayTwoAvailability(data, day1) {
  return Object.fromEntries(Object.keys(data.day2).map(day2 => {
    if (!day1) return [day2, 'available'];
    const { candidates, unverified } = findNightlords(data, { day1, day2 });
    if (!candidates.length) return [day2, 'unavailable'];
    return [day2, candidates.length > unverified.length ? 'available' : 'unverified'];
  }));
}
