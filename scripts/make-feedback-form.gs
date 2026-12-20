// Makes the Salary Survival playtest feedback form in YOUR Google account, in one click.
// It runs in Google Apps Script, not in the game.
//
// How to use (about 2 minutes):
//  1. Open https://script.google.com and click "New project".
//  2. Delete what's there, paste this whole file in, and click Save.
//  3. Click Run (function: makeFeedbackForm). Google asks you to allow it to create forms:
//     review the request and allow it. This script only creates one form and one sheet.
//  4. Open "Execution log": it prints the link to send testers, plus the edit and responses links.
//
// Answers go into a Google Sheet, which becomes the "feedback documented" proof for Milestone 4.

function makeFeedbackForm() {
  const form = FormApp.create("Salary Survival: playtest feedback");
  form.setDescription(
    "Thanks for playing! 2 minutes, 10 questions. No email needed. " +
      "Salary Survival is a student game about your first salary; nothing here is financial advice."
  );
  form.setCollectEmail(false);
  form.setProgressBar(true);

  form.addTextItem().setTitle("Your first name").setRequired(true);
  form
    .addMultipleChoiceItem()
    .setTitle("Had you played Salary Survival before today?")
    .setChoiceValues(["No, this was my first time", "Yes"])
    .setRequired(true);
  form.addMultipleChoiceItem().setTitle("What did you play on?").setChoiceValues(["Phone", "Laptop"]).setRequired(true);
  form
    .addMultipleChoiceItem()
    .setTitle("How far did you get?")
    .setChoiceValues(["Quit in month 1", "Months 2 to 3", "Finished Level 1 (won)", "Lost the run (3 strikes)"])
    .setRequired(true);
  form.addScaleItem().setTitle("How fun was it?").setBounds(1, 5).setLabels("Boring", "Loved it").setRequired(true);
  form
    .addMultipleChoiceItem()
    .setTitle("From month 2, did the cards feel aimed at your money habits?")
    .setChoiceValues(["Yes", "A bit", "No", "Didn't notice"]);
  form
    .addMultipleChoiceItem()
    .setTitle("Did the coach's line at the end of each month make sense?")
    .setChoiceValues(["Yes", "Partly", "No"]);
  form.addParagraphTextItem().setTitle("What confused you or felt broken?");
  form.addParagraphTextItem().setTitle("What one thing would make it better?");
  form.addScaleItem().setTitle("Would you play again?").setBounds(1, 5).setLabels("No", "Definitely").setRequired(true);

  // A sheet that fills in as people answer: the documented feedback.
  const sheet = SpreadsheetApp.create("Salary Survival: playtest responses");
  form.setDestination(FormApp.DestinationType.SPREADSHEET, sheet.getId());

  Logger.log("Send this to testers:  " + form.getPublishedUrl());
  Logger.log("Edit the form:         " + form.getEditUrl());
  Logger.log("Responses sheet:       " + sheet.getUrl());
}
