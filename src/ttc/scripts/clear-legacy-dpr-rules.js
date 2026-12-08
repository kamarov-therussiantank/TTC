const LEGACY_DPR_RULE_ID_MIN = 10000;
const LEGACY_DPR_RULE_ID_LIMIT = 10233;
let cleanupQueue = Promise.resolve();

async function clearLegacyDprRules() {
    const sessionRules = await chrome.declarativeNetRequest.getSessionRules();
    const removeRuleIds = sessionRules
        .map(rule => rule.id)
        .filter(ruleId => ruleId >= LEGACY_DPR_RULE_ID_MIN && ruleId < LEGACY_DPR_RULE_ID_LIMIT);

    if (removeRuleIds.length) {
        await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds });
        console.info(`Removed ${removeRuleIds.length} stale DPR redirect rules.`);
    }
}

function scheduleCleanup() {
    cleanupQueue = cleanupQueue.then(clearLegacyDprRules, clearLegacyDprRules);
    cleanupQueue.catch(error => {
        console.error("Could not clear stale DPR redirect rules:", error);
    });
}

chrome.runtime.onInstalled.addListener(scheduleCleanup);
chrome.runtime.onStartup.addListener(scheduleCleanup);
scheduleCleanup();
