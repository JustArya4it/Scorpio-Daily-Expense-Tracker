/**
 * Google Apps Script: Auto-convert "[Scorpio Daily Expense Tracker][Bug]" emails into GitHub Issues.
 * Setup:
 * 1. Open https://script.google.com and create a new project.
 * 2. Paste this script and set GITHUB_TOKEN in Script Properties.
 * 3. Add a time-driven trigger to run `processScorpioBugEmails` every 5 minutes.
 */
function processScorpioBugEmails() {
  var token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token) throw new Error('Missing GITHUB_TOKEN in Script Properties');

  var threads = GmailApp.search('is:unread subject:"[Scorpio Daily Expense Tracker][Bug]"');
  for (var i = 0; i < threads.length; i++) {
    var messages = threads[i].getMessages();
    for (var j = 0; j < messages.length; j++) {
      var msg = messages[j];
      if (!msg.isUnread()) continue;

      var payload = {
        title: msg.getSubject(),
        body: 'From: ' + msg.getFrom() + '\n\n' + msg.getPlainBody()
      };

      UrlFetchApp.fetch('https://api.github.com/repos/JustArya4it/Scorpio-Daily-Expense-Tracker/issues', {
        method: 'post',
        contentType: 'application/json',
        headers: {
          Authorization: 'Bearer ' + token,
          Accept: 'application/vnd.github+json'
        },
        payload: JSON.stringify(payload)
      });

      msg.markRead();
    }
  }
}
