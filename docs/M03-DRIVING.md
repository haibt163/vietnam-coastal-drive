# Milestone 03 driving verification

**VERIFIED** with `npx.cmd tsx --test tests/simulation.test.ts`. The 60 Hz simulation uses the normal vehicle code. The controlled measurements use a straight road fixture with flat or constant 8% pitch. The corner and traversal checks use the complete game route.

| Measurement | Handover `a3fc3c8` | Revised |
| --- | ---: | ---: |
| Flat 0–60 km/h | 6.62 s | 5.77 s |
| Flat 0–100 km/h | Capped at 93.6 km/h | 16.22 s |
| Flat stop from 60 km/h | 16.49 m | 16.91 m |
| Flat stop from 80 km/h | 28.67 m | 28.76 m |
| Full-lock turning radius at 7.2 km/h | 3.96 m | 3.97 m |
| Peak lateral acceleration in the first 0.50 s of a full steering input at 80 km/h | 34.36 m/s² | 7.40 m/s² |
| Uphill 0–60 km/h on 8% | 8.43 s | 7.90 s |
| Speed after 5 s coasting uphill from 36 km/h on 8% | 18.57 km/h | 12.69 km/h |
| Speed after 5 s coasting downhill from 36 km/h on 8% | 34.49 km/h | 38.38 km/h |
| Peak cruise error at 50 km/h over 10 s uphill on 8% | 2.00 km/h | 0.75 km/h |
| Peak cruise error at 50 km/h over 10 s downhill on 8% | 0.09 km/h | 0.02 km/h |

Stopping distances begin at the first full brake input. Turning radius describes the simulated path at full lock, before adding vehicle width and overhang. The handover code ran the same measurement fixture, with the new target assertions excluded from that baseline run.

## Game route

The 9.01 m centreline radius at 9,196 m was driven in both directions with keyboard-equivalent pedal and steering values held in 100 ms intervals. Northbound apex speed was 17.99 km/h, with 0.99 m maximum deviation from the target lane centre. Southbound apex speed was 18.73 km/h, with 0.64 m maximum deviation. Peak lateral accelerations were 4.01 and 4.72 m/s². Both runs cleared the turn without touching a barrier, then verified recovery in the lane for the current direction.

Separate full-route Node tests used continuous steering and pedal inputs. Northbound covered 19,834.11 m in 1,457.05 simulated seconds with 3.10 m maximum centreline offset. Southbound covered 19,834.03 m in 1,460.42 simulated seconds with 2.89 m maximum centreline offset. Both traversals finished without collisions. The endpoint setback accounts for the difference from the 19,842 m route length. These are simulation traversals. Rendered playback and manual driving are separate checks.

## Model and controls

- The 2.72 m wheelbase bicycle model has speed-sensitive steering and a smooth dry-road lateral limit of 7.4 m/s². Braking reduces that limit. Body roll follows cornering load and the existing 1% crown. Body pitch follows longitudinal load.
- Effective engine pull tapers with speed. The keyboard pedal is eased over 0.20 s on application and 0.09 s on release. Rolling resistance, speed-squared drag, and closed-throttle engine braking act separately. The speed cap is 105.1 km/h forward and 23.4 km/h in reverse.
- Service brake pressure eases over 0.11 s toward a maximum nominal 8.2 m/s². Grade uses the full gravity component along the road. Cruise estimates the force needed on the current grade and cancels on pedal or handbrake input.
- The vehicle holds at rest on an incline. Holding the reverse pedal brings the car to rest before a 0.24 s selection delay. Barrier contact is counted per impact, with collision speed loss reflecting approach angle. Continued contact slows the car and an end barrier stops it.
- The existing engine responds to smoothed pedal load. The existing tyre and coastal layers adjust to cornering load and shoreline exposure. The mix uses the existing local Web Audio sources.

**UNVERIFIED** against a particular production car, measured tyre data or a manual Owner drive. The simplified model approximates body movement and tyre saturation for paved-road exploration.
