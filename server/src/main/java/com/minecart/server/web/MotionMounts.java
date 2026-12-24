package com.minecart.server.web;

import java.util.Set;

/**
 * Structural part of web/src/motionMount.ts for saved boards and peer requests.
 * The geometry worker resolves transforms, clearance and secondary supports.
 */
final class MotionMounts {
    private static final Set<String> FITTINGS = Set.of("motion_frame2", "motion_frame3",
            "motion_frame4", "motion_15", "motion_12");
    private static final Set<String> CARRIERS = Set.of("motion_hub", "motion_shaft0", "motion_6",
            "motion_18", "motion_gear", "motion_2", "motion_pulley", "motion_shaft1", "motion_crank");
    private static final Set<String> TRACK = Set.of("motion_railway0", "motion_41", "motion_42",
            "motion_43", "motion_44");

    private MotionMounts() {}

    private static boolean fitsPost(String model) {
        return FITTINGS.contains(model) || CARRIERS.contains(model) || switch (model) {
            case "motion_14", "motion_3", "motion_21", "motion_22" -> true;
            default -> false;
        };
    }

    static boolean required(String model) {
        return model.startsWith("motion_") && (fitsPost(model) || TRACK.contains(model) || switch (model) {
            case "motion_frame0", "motion_axle", "motion_belt", "motion_rod",
                    "motion_road", "motion_rail", "motion_27", "motion_29" -> true;
            default -> false;
        });
    }

    static boolean acceptsJoint(String model) {
        // mount-only subset of driveKit.ts kitRotor
        return CARRIERS.contains(model) || switch (model) {
            case "motion_13", "motion_slide", "motion_frame4", "motion_12", "motion_14", "motion_axle", "motion_3",
                    "motion_road", "motion_rail", "motion_29", "motion_21", "motion_22" -> true;
            default -> false;
        };
    }

    static boolean deckLoad(String model) {
        return switch (model) {
            case "motion_frame1", "motion_13", "motion_bearing", "motion_slide", "motion_kart1",
                    "motion_railway1" -> true;
            default -> false;
        };
    }

    private static int sockets(String fitting) {
        return switch (fitting) {
            case "motion_15", "motion_14" -> 4;
            case "motion_frame3", "motion_frame4" -> 3;
            case "motion_frame2", "motion_12", "motion_2", "motion_6" -> 2;
            default -> 1;
        };
    }

    static boolean compatible(String host, String port, String child, double[] pins) {
        // A caster straddles two distinct underside sockets in ascending order.
        if (child.equals("motion_29")) {
            if (host.equals(child) || !port.startsWith("caster") || port.length() != 8) return false;
            int first = port.charAt(6) - '0', second = port.charAt(7) - '0';
            if (first < 0 || first >= second || second > 9 || second >= pins.length / 2) return false;
            double dx = pins[2 * second] - pins[2 * first];
            double dz = pins[2 * second + 1] - pins[2 * first + 1];
            return Math.abs(Math.hypot(dx, dz) - 12) <= 1e-6;
        }
        return switch (port) {
            case "deck0", "deck1", "deck2", "deck3" -> host.equals("motion_14") && deckLoad(child);
            case "post0", "post1", "post2", "post3" -> child.equals("motion_frame0")
                    && port.charAt(4) - '0' < sockets(host)
                    && (FITTINGS.contains(host) || host.equals("motion_frame1") || host.equals("motion_13"));
            case "cap0", "cap1", "cap2", "cap3" -> host.equals("motion_frame0") && fitsPost(child)
                    && port.charAt(3) - '0' < sockets(child);
            case "hub0", "hub1", "hub2", "hub3" -> host.equals("motion_21") && child.equals("motion_hub");
            case "wheel" -> host.equals("motion_hub") && (child.equals("motion_road") || child.equals("motion_rail"));
            case "arm" -> host.equals("motion_bearing") && child.equals("motion_crank");
            case "drive" -> child.equals("motion_axle") && (CARRIERS.contains(host)
                    || host.equals("motion_bearing") || host.equals("motion_5") || host.equals("motion_shaft2")
                    || host.equals("motion_14") || host.equals("servo_compact") || host.equals("servo_heavy"));
            case "driveB" -> child.equals("motion_axle")
                    && (host.equals("motion_5") || host.equals("motion_6") || host.equals("motion_shaft0"));
            case "belt" -> host.equals("motion_pulley") && child.equals("motion_belt");
            case "crank" -> host.equals("motion_crank") && child.equals("motion_rod");
            case "track" -> host.equals("motion_railway1") && TRACK.contains(child);
            case "points" -> host.equals("motion_42") && child.equals("motion_27");
            default -> false;
        };
    }
}
