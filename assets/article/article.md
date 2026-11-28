# gondola has no hands.

![gondola standing in a field in front of a falling red chart, a padlock at his feet. "no hands."](cover.png)

**the short version.** $GONDOLA is a meme coin on solana, launched on pump.fun. the mascot is gondola, a 2015 imageboard character with no arms. 100% of the creator fees go to a bot wallet. the bot buys $GONDOLA with them and locks what it buys on streamflow for 4 years, in batches. the dev buy at launch is locked the same way. every lock is on the site with its streamflow link, so you can check it yourself.

## who gondola is

gondola is a brown head on two very long legs. no arms, no body. two dot eyes, a yellow muzzle, a pink tongue.

he was first drawn in summer 2015 on ylilauta, a finnish imageboard, by an italian anon called "scary pizza." he comes from spurdo spärde. by november 2015 he was all over krautchan, and from there everywhere else.

he doesn't talk. he walks into a painting, a field, a city at night, and he stands there and watches. that's all he does.

a few lines people wrote about him back then:

- "gondola was not a mistake." (krautchan, nov 2015)
- "gondolas are relaxed, harmless creatures that observe their environment. they rarely interfere anything, but just keep observing." (his vk profile)
- "having no hands he embodies the taoist principle of wu-wei (non-action)." (same profile, quoted on know your meme)

his only quote is an empty one: ” ”

gondola isn't ours. he belongs to the anons who drew him. we just watch him too.

sources: [know your meme](https://knowyourmeme.com/memes/gondola), [meemi.info](https://meemi.info/w/Gondola), [the philosopher's meme](https://thephilosophersmeme.com/articles/a-short-note-on-gondola/).

## why a coin with no hands

every chart, every day, someone tells you to do something. buy. sell. ape. hedge. panic.

every one of those is done with hands.

gondola has no hands. he never got the option. so he does the only thing he can. he watches. the market goes up, he watches. it goes down, he watches. sideways for a month, he's still standing there.

that's the joke. we wanted the coin to work the same way. so every bag the bot buys, and the dev buy, goes into a lock that can't be touched for 4 years from the day it's made. no hands, on-chain, where anyone can look.

## how it works

![ms paint diagram: creator fees, then the bot, then it buys $gondola, then a padlock, "locked 4 years". below: the dev buy at launch goes to the same lock. gondola stands on the right. "he watches."](fig/01_flow.png)

1. **creator fees go to the bot.** pump.fun pays a creator fee on every trade. through pump.fun's fee sharing, from the moment fee sharing is set, minutes after launch, 100% of it goes to the gondola bot wallet.
2. **the bot claims and buys.** every few minutes the bot claims whatever fees are waiting and buys $GONDOLA with them. it works on the bonding curve before graduation and in the pumpswap pool after.
3. **the bot locks what it bought.** the bought tokens sit in the bot wallet until there's enough for a lock. then the bot puts all of them into one streamflow lock for 4 years.
4. **the dev buy was locked first.** the dev bought at launch like anyone else. that bag went into a streamflow lock for 4 years, made the same way.

why batch instead of locking every buy? streamflow charges for every lock: a flat fee in sol (about 0.16 to 0.175 sol when we checked, the bot reads the live number) plus 0.5% of the tokens being locked, charged on top. a lock for every small buy would burn most of the fees on lock fees. so right now the bot waits until the pending tokens are worth about 2 sol, or 24 hours have passed and they're worth at least 0.5 sol. then it makes one lock. it holds back about 0.2 sol so it can always pay for the next one.

## the lock, exactly

streamflow is a token vesting and locking protocol on solana. a lock is a contract that holds tokens and releases them on a date. every gondola lock is made with the same settings:

- **unlock date: 4 years after that lock was made.** all of it unlocks at once on that date. not before, and not in pieces.
- **can't be canceled.** `cancelableBySender` and `cancelableByRecipient` are both off. not by us, not by anyone.
- **can't be transferred.** `transferableBySender` and `transferableByRecipient` are both off. the lock can't be handed to another wallet.
- **can't be topped up.** each batch is its own lock with its own date.

the recipient of each lock is the wallet that made it: the bot wallet for the bot's locks, the dev wallet for the dev lock. nothing moves by itself at the end. automatic withdrawal is off. so here's the plain version: 4 years after each lock is made, its tokens become withdrawable by the wallet that locked them. the first ones open in late 2030. we're saying that now so nobody is surprised then.

the bot also refuses to run on mainnet with any lock length other than 4 years. that's in the code, not a promise in a post. before launch we made a test lock with the same code on solana devnet, and read every setting back from the chain: [the devnet lock](https://app.streamflow.finance/contract/solana/devnet/7xgizdzg6Y8iQq13nTwbKW1m6YynFLv8K6CeBpf729jD).

## what the lock doesn't do

it doesn't touch anyone else's tokens. if you buy $GONDOLA, you can sell it whenever you want. "no hands" is about gondola and the bags the bot locks, not about you.

it doesn't stop the price from going down. meme coins go down all the time. a locked bag is just a bag that can't be sold until its date.

and it doesn't mean anything beyond what the lock shows. we're not making promises about the dev past the dev lock. the lock is the whole claim.

## check it yourself

![ms paint drawing of a streamflow lock page with the unlock date, who can cancel, who can transfer and the sender circled in red. notes: "4 years later", "nobody", "nobody", "paste it in solscan".](fig/02_check.png)

don't take a post's word for it. this takes two minutes.

1. open the site and scroll to the locks. each bag has a link.
2. the link goes to its page on app.streamflow.finance, not to our site.
3. check the amount matches.
4. check the unlock date. it should be 4 years after the lock was created.
5. check who can cancel and who can transfer. it should be nobody, on both.
6. check the sender. it should be the bot wallet (or the dev wallet, for the dev lock). paste that address into solscan and you'll see every claim, buy and lock it ever made. the recipient is the same wallet. that's where the tokens go after the 4 years.

the site reads the locks straight from the chain every minute. if the site and streamflow ever disagree, believe streamflow.

## how to be gondola

![six ms paint panels: ” ” means gm. no hands. just watch. armless, a holder. he had hands, someone sold. gondola was not a mistake.](fig/03_words.png)

there isn't much to learn.

- **” ”** is the greeting. someone says gm, you reply with empty quotes. nothing in them. that's his only quote.
- **no hands.** is the answer to every urge to sell, ape or panic.
- **just watch.** is the only instruction.
- **armless** is a holder. **he had hands.** means someone sold. no hate. just a fact.
- **gondola was not a mistake.** is the creed.
- **"N bags with no hands."** is the lock count. we say it instead of a price.

once a day there's a watch hour: everyone posts gondola watching something. a chart, the sea, a campfire, their own window. that's it.

## a few honest notes

- there are other gondola coins. there's an eth $gondola that's been around since 2024, and it says "no arms, can't sell" too. we like them. our difference is the locks, and you can check those.
- the bot is software. if it stops answering, the site says so. unclaimed fees just wait for the bot to claim them when it's back.
- $GONDOLA is a meme coin. there's no roadmap and nothing to expect. not financial advice.

gondola was not a mistake.

” ”
