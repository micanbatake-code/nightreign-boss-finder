function scheduleMatch(data, lord, { day1, day2, dlc }) {
  if (!day1 && !day2) return 'supported';

  const match = (schedule = {}) => Object.entries(schedule).some(
    ([first, seconds]) => (!day1 || day1 === first) && (!day2 || seconds.includes(day2))
  );

  if (match(lord.nights)) {
    if (dlc === false && day1 && day2 && lord.dlcObservedNights?.[day1]?.includes(day2)) {
      return 'unverified';
    }
    return 'supported';
  }
  if (lord.incompleteSchedule) {
    if (data.dlcDay1.includes(day1) || data.dlcDay2.includes(day2)) return 'excluded';
    // Each base boss can occur independently. The observed pairs are incomplete.
    return day1 && day2 ? 'unverified' : 'supported';
  }
  return match(lord.unresolvedNights) ? 'unverified' : 'excluded';
}

function eventMatch(data, lord, { day1, day2, event, terrain, dlc }) {
  if (!event) return 'supported';

  const possibleEvents = event === 'unknown' ? Object.keys(data.events) : [event];
  let hasUnverifiedException = false;
  const blockedEvents = data.terrainRules.blockedEvents[terrain] ?? [];
  for (const id of possibleEvents) {
    if (blockedEvents.includes(id)) continue;
    if (lord.events.includes(id)) return 'supported';
    const observation = data.eventExceptions[id]?.[lord.id];
    if (!observation || dlc === false || (terrain && terrain !== 'greatHollow')) continue;

    // A documented example establishes possibility. Its particular boss does
    // not establish that other schedules are excluded.
    const agreesWithObservation = (!day1 || !observation.day1 || day1 === observation.day1) &&
      (!day2 || !observation.day2 || day2 === observation.day2);
    if (agreesWithObservation && scheduleMatch(data, lord, {
      day1: day1 || observation.day1,
      day2: day2 || observation.day2
    }) === 'supported') return 'supported';
    hasUnverifiedException = true;
  }
  return hasUnverifiedException ? 'unverified' : 'excluded';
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
    if (schedule === 'excluded') continue;
    const occurrence = eventMatch(data, lord, { day1, day2, event, terrain, dlc });
    if (occurrence === 'excluded') continue;

    candidates.push(lord.id);
    const gaps = [];
    if (schedule === 'unverified') gaps.push('schedule');
    const supportedSeconds = lord.raidDisagreements?.[raid]?.[day1];
    if (supportedSeconds && !(day2 ? supportedSeconds.includes(day2) : supportedSeconds.length)) {
      gaps.push('raid');
    }
    if (occurrence === 'unverified') gaps.push('eventException');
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
