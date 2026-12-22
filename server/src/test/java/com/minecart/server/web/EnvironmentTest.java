package com.minecart.server.web;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.minecart.registry.AllComponents;
import com.minecart.registry.AllElementInfos;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class EnvironmentTest {
    @BeforeAll static void initialize() {
        AllComponents.init();
        AllElementInfos.init();
    }

    private JsonObject input() {
        return JsonParser.parseString("""
                {"board":{"title":"Sensor","mode":"3d","cols":9,"rows":7,
                  "gravity":0,"ambient":0.5,"sun":[0,1,0],
                  "parts":[
                    {"id":"b","model":"battery","x":12,"y":0,"z":6,"turn":0,"params":[5,0]},
                    {"id":"p","model":"photo","x":12,"y":5,"z":0,"turn":0,"control":0.5},
                    {"id":"lamp","model":"lamp","x":12,"y":10,"z":0,"turn":2}]},
                 "devices":[
                    {"id":"b","kind":"BATTERY","xz":[0,0,24,0],"params":[5,0]},
                    {"id":"p","kind":"RESISTOR","xz":[0,0,24,0],"params":[75025],
                     "optical":{"kind":"photo","base":0.25,"links":[{"id":"lamp","weight":0.75}]}},
                    {"id":"lamp","kind":"RESISTOR","xz":[24,0,0,0],"params":[50]}]}
                """).getAsJsonObject();
    }

    @Test void ratedPowerForwardCurrentAndLaserThreshold() {
        assertEquals(.25, WebCircuit.drive("lamp_3v", .05, 1.5), 1e-9);
        assertEquals(.25, WebCircuit.drive("lamp_6v", -.05, -3), 1e-9);
        assertEquals(.5, WebCircuit.drive("led_green", .01, 2.2));
        assertEquals(0, WebCircuit.drive("rgb", -.01, -2.2));
        assertEquals(0, WebCircuit.drive("laser", .004, .88));
        assertEquals(.5, WebCircuit.drive("laser", .012, 2.64), 1e-9);
    }

    @Test void temperatureAppliesToBothPassesAndDoesNotLeakBetweenWorlds() {
        var standard = new WebCircuit(input(), Map.of(), 10);
        for (int temp : new int[]{125, -40}) {
            var request = input();
            request.getAsJsonObject("board").addProperty("temperature", temp);
            var hot = new WebCircuit(request, Map.of(), 10);
            double gain = 1 / (1 + .0001 * (temp - 27));
            double light = Math.min(1, .25 + .75 * gain);
            double adjusted = 5 * gain / (100 + 99900 * (1 - light));
            var first = hot.step(Map.of(), null);
            assertEquals(light, first.get("p").light(), 1e-7);
            assertEquals(adjusted, first.get("p").current(), 1e-7);
            assertEquals(.05, standard.step(Map.of(), null).get("p").current(), 1e-7);
            assertEquals(adjusted, hot.step(Map.of(), first).get("p").current(), 1e-7);
        }
    }

    @Test void invalidConditionsAndInconsistentSensorValuesAreRejected() {
        Map.of("ambient", -0.1, "temperature", 126.0, "gravity", 4.1).forEach((key, value) -> {
            var request = input();
            request.getAsJsonObject("board").addProperty(key, value);
            assertThrows(IllegalArgumentException.class, () -> new WebCircuit(request, Map.of(), 10));
        });
        var request = input();
        request.getAsJsonObject("board").addProperty("ambient", 1);
        assertThrows(IllegalArgumentException.class, () -> new WebCircuit(request, Map.of(), 10));
    }
}
