# Dwell Time: changes

Spoilers.

## 1.0.1

Made and tested on engine 0.4.0. Progress saved in 1.0 carries on.

**Fixed**

- Gary's resets are counted by which of the four happened. Before, one went missing if he rang before you'd met him, and his quest never ended.
- The quest for Vera's memos is marked done when all four are found.
- Daemon, the Switchboard, Vera and the journal send you to whoever is left, whatever order you unmask the crew in. The last gate's hint does too.
- You can't go onto the Wire without a weapon. The game says where yours is.
- The first jump in developer mode starts with five hearts, in chapter 1, with the clock held. Later jumps match normal play more closely, and `jumps.quest` lists what each one leaves out.

**Better**

- Each memo has its own year, subject and reply, in the game and in the evidence.
- Each password piece is on one line in the evidence, so a page never cuts it in two.
- Gary says why the supply closet's password has no exclamation mark, before you need it.
- Vera says more about what she expected, and what she got wrong.
- The incident report lists what you found, and what is still to do. The ending answers to it.
- A summary closes the case: memos, evidence, resets and the root cause you chose. The engine's closing screen already shows the time played, so the summary doesn't.
