"""Selected electrical models, relative to display/build, and preview camera positions."""


def sources():
    # Picks.java and lineup.py use the original selection models with renamed
    # sprites. Read their own atlases directly so a new draw.py run is sufficient.
    # Keep the paired top/bottom socket view on the original
    # plate. The archived fibre coil and sleeves have no catalogue entries.
    series = (
        "selection/C_solar_panel selection/B_battery selection/B_battery_cell crank-laser/dynamo_D "
        "selection/B_motor selection/D_fan chosen_slowmotor chosen_fan "
        "selection/D_speaker chosen_mic chosen_piezo chosen_radio "
        "chosen_recording chosen_music chosen_alarm chosen_space "
        "selection/B_lamp selection/lit_B_lamp selection/A_led selection/lit_A_led "
        "chosen_rgb chosen_spotlight reference_laser instruments/large_8 "
        "selection/A_switch chosen_press shake_B chosen_tilt "
        "instruments/reed_B instruments/touch_B instruments/photo_A chosen_ir "
        "selection/C_resistor selection/A_diode chosen_photodiode selection/B_transistor_npn "
        "selection/B_transistor_pnp selection/B_ic chosen_amp - "
        "selection/A_varres_bar selection/A_varres_tee selection/D_varres_clock chosen_film20 "
        "chosen_film100 selection/A_capacitor_small selection/B_capacitor_medium selection/D_capacitor_big "
        "dials/strip4_V dials/strip4_A chosen_probe chosen_snap "
        "chosen_jumper chosen_audio chosen_wire - "
        "chosen_tree chosen_holder chosen_guide - "
        "chosen_hooks chosen_magnet chosen_cover chosen_rotor"
    )
    result = {}
    for i, model in enumerate(series.split()):
        if model == "-":
            continue
        group, _, stem = model.rpartition("/")
        pitch = {"D_speaker": 54, "C_solar_panel": 144, "large_8": 144}.get(stem, 100)
        result[f"s{i}"] = (group or "6688/picks", stem, (28, pitch, 100))

    # Expansion.java displays state zero. Generate with studies.py picks last,
    # since the full comparison sheets use a different atlas in the same folder.
    expansion = [
        ("knife_C", 53), ("limit_D", 49), ("rocker_B", 59), ("selector_D", 76),
        ("coin_B", 100), ("jack_A", 48), ("inductor_H", 76), ("trim_F", 76),
        ("bridge_C", 76), ("crystal_B", 76), ("fork_F", 86), ("motion_C", 76),
        ("range_A", 53), ("wet_D", 114), ("servo_B", 92), ("servo_F", 92),
        ("pump_H", 76), ("winch_A", 76), ("scope_A", 65), ("generator_B", 67),
        ("counter_A", 58), ("compass_A", 129),
    ]
    for i, (stem, pitch) in enumerate(expansion, 1):
        result[f"e{i}"] = ("expansion", stem + "pick0", (24, pitch, 100))

    # Match the single snap's A finish (6688/picks/revisions.py) and use
    # Artwork.java's wire camera. All lengths retain the stock geometry.
    for n in range(2, 8):
        result[f"w{n}"] = ("collection", f"A_wire_{n}", (29, 104, 100))

    # Selected stills in Magnetics.java and Crossing.java.
    result.update({
        "transformer": ("power", "transformer_pick", (23, 82, 100)),
        "fuse": ("power", "fuse_pick_rest", (23, 82, 100)),
        "breaker": ("power", "breaker_pick_rest", (23, 82, 100)),
        "relay": ("magnetics", "relay_A", (32, 85, 100)),
        "electromagnet": ("magnetics", "pivot_C", (32, 85, 100)),
        "solenoid": ("magnetics", "solenoid_H", (32, 85, 100)),
        "traffic_light": ("crossing", "signal_G_0", (24, 53, 100)),
        "barrier": ("crossing", "gate_H_0", (24, 53, 100)),
        "bell": ("crossing", "bell_C_0", (24, 53, 100)),
    })
    return result
