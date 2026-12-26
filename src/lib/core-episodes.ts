// Each conversation alternates between Parthi and Sayan, starting with Parthi.
type Episode = readonly [string, string, string, string];
type Track = "dsa" | "aiml" | "communication";

const episodes: Record<Track, readonly Episode[]> = {
  dsa: [
    [
      "I keep picking the wrong box. I ask for box number two and the computer gives me the third one!",
      "Imagine you're standing beside the first box. An index tells you how many steps to walk from there.",
      "So I take zero steps for the first box, one for the second, and two for the third?",
      "Exactly. The number inside the box is its value. The number in brackets tells you where to look.",
    ],
    [
      "I've lost my parcel ticket in a pile of receipts. They're in no particular order. Where do I start?",
      "Try a linear search. Pick up each receipt in turn and compare its number with the one you need.",
      "Mine is forty. I see twelve, then sixty, then forty. Can I stop there?",
      "Yes, for a first match. You checked three receipts. If none matched, you'd have to reach the end before saying so.",
    ],
    [
      "A library has hundreds of numbered lockers. Would you really walk past every one to find locker seventy?",
      "If the numbers are sorted, try binary search. Start halfway along. Suppose the middle locker is fifty.",
      "Then seventy must be farther along. I can skip everything up to and including fifty.",
      "Right. Check the middle of the remaining lockers next. Each comparison cuts the search roughly in half because you know their order.",
    ],
    [
      "Every hour the bakery asks how many buns we've sold today. I'm tired of counting the same receipts.",
      "Keep a running total. Start at zero. Sell four buns at breakfast and your total becomes four.",
      "Then we sell six at lunch, so we're at ten. Another three in the afternoon makes thirteen.",
      "Exactly. Keep each total if you want a history. Now you can see how many had sold by any point in the day.",
    ],
    [
      "Our bakery sold thirteen buns by closing time. How many did we sell after breakfast?",
      "Remember those running totals? Four had already sold by the end of breakfast. Take those four away from thirteen.",
      "Nine! The closing total already included breakfast, so subtracting it leaves lunch and the afternoon.",
      "That's a range sum. Start with the total through the last period you want, then remove everything before the first.",
    ],
    [
      "Our delivery manager wants the total parcels for every three days in a row. Must I start over each time?",
      "Slide a window instead. Say Monday through Wednesday gave us four, six and two parcels. That's twelve.",
      "Thursday brings five. To count Tuesday through Thursday, I drop Monday's four and add Thursday's five.",
      "Exactly. Twelve becomes thirteen. The middle two days stayed inside the window, so you never needed to count them again.",
    ],
  ],
  aiml: [
    [
      "Can a computer learn to predict how long a taxi ride will take? I've got a spreadsheet of past trips.",
      "Think of each row as a practice question. The distance and start time are clues, which we call features.",
      "And the minutes the ride actually took are the answer. Is that what people mean by the target?",
      "Yes. A model learns from those past answers. For a new trip, it only gets clues available when you book.",
    ],
    [
      "My cousin scored perfectly on a quiz after memorising every question. I wonder how she'd do on a fresh one.",
      "Models need a fresh quiz too. Imagine fifty past rides. Set ten aside before you begin training.",
      "So the model learns from forty rides and predicts the travel times for the other ten?",
      "Right. Compare those predictions with the recorded times. Keeping those ten rides out of training gives you a fairer test on unfamiliar examples.",
    ],
    [
      "Our weather app predicted rain for three days this week. How can we tell whether its forecasts were good?",
      "Compare each prediction with what happened. An accurate forecast can mean correctly predicting a dry day, too.",
      "Suppose we check five days. It got two rainy days and two dry days right, and missed once.",
      "That's four correct out of five, or eighty percent accuracy. Remember, five days tell us very little about the whole year.",
    ],
    [
      "My phone warned me that a parcel would be late, so I stayed home. It arrived right on time!",
      "That's a false alarm. The model raised a warning for a problem that didn't happen.",
      "What about yesterday? A parcel came late and the phone stayed quiet. Is that another false alarm?",
      "That's a miss. Picture a doorbell. Ringing when nobody's there and staying silent when a guest arrives are two different mistakes.",
    ],
    [
      "Our parcel alerts have people changing their plans. How often can they trust a warning?",
      "That's a question about precision. Start with the orders that actually triggered an alert. Say there were ten.",
      "I checked those ten. Eight really did arrive late, while two made it on time.",
      "Then eight out of ten warnings were correct. That's eighty percent precision. We still don't know how many late deliveries slipped through without any warning.",
    ],
    [
      "Yesterday our parcel alerts sounded reliable. Then three customers called about delays we'd missed. How do we count those?",
      "Measure recall. Start with all the deliveries that really arrived late, even the ones that got no alert.",
      "I found twelve late orders. We sent warnings for nine of them and missed the other three.",
      "Nine out of twelve is seventy-five percent recall. Precision asks whether warnings were right. Recall asks how many actual delays we caught.",
    ],
  ],
  communication: [
    [
      "I told my teammate the poster was almost ready. Now she's about to leave for the printer, and I still need approval.",
      "Almost can mean five minutes or two hours. Tell her what's done, what's left and when you'll update her.",
      "How about this? The design is ready. I'm waiting for approval. I'll message you by noon before you leave for the printer.",
      "Much clearer. She can plan her morning, and you've promised an update that's yours to give.",
    ],
    [
      "My manager asked for the latest file before lunch. I've got three versions and no idea which one she meant.",
      "Ask a question that's easy to answer. Offer the likely options, then check the deadline.",
      "Would this work? Do you want the draft or the approved copy? Is eleven thirty early enough?",
      "Yes. She can answer both questions in one message. That small check could save you an hour of polishing the wrong file.",
    ],
    [
      "A shopper wants her replacement today. The warehouse promised to call this afternoon. Can I say it's coming today?",
      "Picture booking a train. A message about your waiting list position doesn't guarantee you a seat.",
      "So I'd say, I know you've been waiting. The warehouse will call this afternoon. We still need them to confirm delivery.",
      "That works. Name the event that's certain, be honest about what's still open, and tell the customer how to follow up.",
    ],
    [
      "My teammate asked what I thought of her presentation. I found it confusing. How can I say that kindly?",
      "Pick one thing you noticed and explain its effect. Give her a small change she can try.",
      "Maybe, the two routes use the same colour on the map, so I can't tell them apart. Could we make one blue?",
      "That's useful. She knows exactly where you got lost and has a practical way to fix it.",
    ],
    [
      "I agreed to run the welcome desk, and now a colleague wants me to collect lunch at the same time.",
      "You can help without taking on two jobs at once. Explain the clash and offer an option you can manage.",
      "I could say, I'm at the desk until one. I can pick up lunch at one fifteen. Would that work?",
      "Yes. If that timing is too late, your colleague still has time to find somebody else.",
    ],
    [
      "I'm heading home. I left a note saying the printer needs attention. Is that enough for the next shift?",
      "Imagine arriving to that note. Who's fixing it? What should they do first? When does it need to work?",
      "Let me try again. Ravi, please refill the paper tray before the nine o'clock workshop. Can you confirm when it's ready?",
      "Now Ravi can take ownership. You've named the person, the next action, the deadline and how to close the loop.",
    ],
  ],
};

export function coreEpisode(skill: Track, lesson: number): readonly string[] {
  return episodes[skill][lesson] ?? [];
}
