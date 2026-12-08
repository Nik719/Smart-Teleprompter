// Mock calls where the host paraphrases points with few or no shared keywords (tests R16).
export default [
  {
    title: 'Discovery call, paraphrased',
    points: [
      'What is your budget for this project?',
      'Who are the decision makers on your team?',
      'What timeline are you working towards?',
      'Which tools do you currently use for invoicing?',
    ],
    script: [
      { say: 'Thanks for jumping on, I know you are busy this week.' },
      { say: 'How much money have you set aside for all of this?', covers: 0 },
      { say: 'Who gets the final say on whether we go ahead?', covers: 1 },
      { say: 'Okay great, that is really helpful context.' },
      { say: 'When do you need this to be finished by?', covers: 2 },
      { say: 'How do you bill your clients at the moment, what software?', covers: 3 },
    ],
  },
  {
    title: 'Interview practice, paraphrased',
    points: [
      'Ask about team size and structure',
      'Ask about the interview next steps',
      'Ask what success looks like in the first 90 days',
    ],
    script: [
      { say: 'That all sounds great, I really enjoyed hearing about the product.' },
      { say: 'How many people are on the team and how is it organised?', covers: 0 },
      { say: 'What would you expect me to achieve in my first three months?', covers: 2 },
      { say: 'And what happens after today, what is the rest of the process?', covers: 1 },
    ],
  },
  {
    title: 'Status call, paraphrased',
    skips: [1],
    points: [
      'Recap last week deliverables',
      'Blockers on API access',
      'Agree on next sprint priorities',
      'Confirm date for the next review',
    ],
    script: [
      { say: 'Hi all, let us get going, we have a lot to get through.' },
      { say: 'So, quick look back at what we shipped over the last seven days.', covers: 0 },
      { say: 'What should we focus on in the next two weeks?', covers: 2 },
      { say: 'When shall we all meet again to look at progress?', covers: 3 },
    ],
  },
  {
    title: 'Investor update, paraphrased',
    points: [
      'Revenue growth this quarter',
      'Runway and burn rate',
      'Ask for introductions',
    ],
    script: [
      { say: 'Thanks for making the time today.' },
      { say: 'Sales went up a lot over the last three months.', covers: 0 },
      { say: 'We have enough cash for about a year and a half at our current spending.', covers: 1 },
      { say: 'If you know anyone we should be talking to, please connect us.', covers: 2 },
    ],
  },
];
