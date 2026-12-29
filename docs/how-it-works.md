# How it works

```
what happens on the page
        |
     senses  ->  network  ->  action, gaze, posture, memory
     (mind.js)   (brain.js)            |
                                 body (flock.js)
                                /               \
                        flight.js              acts.js
                                \               /
                                 drawing (rig.js)
```

| File | What it does |
|---|---|
| `src/mind.js` | Characters, senses, needs, actions, and the network itself |
| `src/brain.js` | The trained weights |
| `src/flock.js` | Fills in the senses, chooses seats, moves and draws the birds |
| `src/flight.js` | Flight physics |
| `src/acts.js` | The animation of each action |
| `src/rig.js` | The drawing: a pose in, SVG attributes out |

## The mind

Ten times a second, each sitting bird passes 54 numbers through the network:

- **The visitor:** how near, how fast, whether it is closing in or resting, and how much they trust it
- **The page:** scrolling, shaking, a change of light, the visitor coming back
- **The flock:** where its mate is, who is in the air, alarm, calls, yawns, invitations to play
- **The time of day**
- **Itself:** tired, itchy, bored, afraid, excited, lonely, what it did recently
- **Its five traits**, two random numbers, and eight memory cells

The network has two hidden layers of 48 and 32 cells. Its output is:

- a probability for each of the **21 actions**, from which one is drawn at random
- a probability for each of the 5 things to **look at**
- three values for **posture**: tall, puffed up, quick
- new values for the **memory cells**, which come back as input the next time

Needs such as tiredness follow fixed rules in `live()`. The network only sees them and decides what to do about them. While a bird is busy, only fleeing can interrupt it.

## The body

The network chooses *what* to do. `flock.js` works out *how*: which free seat is best, whether it is close enough to hop, and what to do when a seat disappears. A few rules are fixed there: a bird that is touched always leaves, and so does one whose seat is gone.

Trust rises while the pointer is calm and falls when a bird is scared off. The demo keeps it in `localStorage` as one number.

## Flight

The pilot asks for an acceleration, and the physics delivers what the wings can do:

- **Lift** grows with the square of the speed, so a slow bird has to flap hard.
- **Thrust** comes mostly on the downstroke, which gives a small surge with each beat.
- **Drag and gravity** always act. When little force is needed, the bird glides and sinks.
- **Banking** follows from the lift: the bird rolls until its lift points where it is needed.

There is a third dimension, towards the viewer. Birds turn through it instead of flipping over, and they pass in front of the text and behind it.

To land, a bird comes in below the seat and swoops up, which turns speed into height, then brakes with its wings spread. If the seat is taken in the meantime, it goes round again.
