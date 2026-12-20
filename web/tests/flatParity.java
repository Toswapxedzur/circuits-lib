import com.minecart.physics.*;
import com.minecart.physics.constraint.*;
import java.util.*;

// Run from web/ as documented in PHYSICS2D.md. All results come from the
// existing Java implementation, independent of the port and its tests.
class FlatParity {
    static AnchorPoint at(Body a) { return AnchorPoint.atCentre(a); }

    static void run(String name, List<Body> bodies, Constraint... cs) {
        SolverResult result = Solver.solve(SolverConfig.defaults(), Arrays.asList(cs));
        List<Number> row = new ArrayList<>(List.of(result.iterations(), result.residual(), result.converged()?1:0));
        for (Body b : bodies) {
            row.add(b.position().x()); row.add(b.position().y()); row.add(b.angle());
            row.add(b.rotationPivot().x()); row.add(b.rotationPivot().y());
        }
        for (Constraint c : cs) row.add(c.residual());
        cases.add("  \"" + name + "\": " + row);
    }
    static final List<String> cases = new ArrayList<>();
    public static void main(String[] args) {
        Body a = Body.free("a", new Vec2(-1, 0));
        Body b = Body.free("b", new Vec2(1, 0));
        run("multi", List.of(a,b), new DistanceConstraint(at(a),at(b),2),
            new SpringConstraint(at(a),new Vec2(-5,0),1),new SpringConstraint(at(b),new Vec2(5,0),1));
        a = Body.pivoted("a",new Vec2(1,1),new Vec2(0,1));
        b = Body.oriented("b",new Vec2(3,2));
        run("pin", List.of(a,b), new PinJointConstraint(new AnchorPoint(a,new Vec2(.5,.25)),at(b)));
        a = Body.free("a",new Vec2(0,0));
        b = Body.oriented("b",new Vec2(2,1));
        run("orientation",List.of(a,b),new EdgeOrientationConstraint(new AnchorPoint(a,new Vec2(.3,.7)),at(b),new Vec2(3,-.5)));
        a = Body.free("a",new Vec2(-1,1));
        b = Body.oriented("b",new Vec2(3,2));
        run("pivot",List.of(a,b),new EdgePivotConstraint(new AnchorPoint(a,new Vec2(.3,.7)),at(b),new Vec2(.5,0)));
        a = new Body("a",new Vec2(.5,1),.25,new Vec2(0,.5),.5,1.5);
        run("spring",List.of(a),new SpringConstraint(new AnchorPoint(a,new Vec2(.1,.9)),new Vec2(1,1),.15));
        a = Body.locked("a",new Vec2(0,0));
        b = Body.locked("b",new Vec2(5,0));
        Body mid = Body.free("mid",new Vec2(1,0));
        run("blocked",List.of(a,mid,b),new DistanceConstraint(at(a),at(mid),1),new DistanceConstraint(at(mid),at(b),1));
        // 16 pairings of desktop lock modes, using off-centre anchors.
        for (int i=0; i<4; i++) for (int j=0; j<4; j++) {
            a=body(i,0); b=body(j,3);
            run("locks"+i+j,List.of(a,b),new DistanceConstraint(new AnchorPoint(a,new Vec2(.5,.25)),
                new AnchorPoint(b,new Vec2(-.5,.25)),1.75));
        }
        System.out.println("{\n" + String.join(",\n", cases) + "\n}");
    }
    static Body body(int mode,int x) {
        Vec2 p = new Vec2(x,0);
        return switch(mode) {
            case 0 -> Body.free(x,p);
            case 1 -> Body.oriented(x,p);
            case 2 -> Body.pivoted(x,p,new Vec2(x,1));
            default -> Body.locked(x,p);
        };
    }
}
