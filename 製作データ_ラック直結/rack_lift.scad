/* Rack lift, millimetres. Set part to export. */
part = "rack";
af = 3.15;
$fn = 48;
m = 26/12;
pitch = PI*m;
r = 13;
base_r = r*cos(20);
root_r = r-1.25*m;
tip_r = r+m;
half_tooth = 90/12-0.45;
function inv(a) = a*180/PI-atan(a);
function flank(rr) = half_tooth + inv(tan(20)) - inv(sqrt(pow(rr/base_r,2)-1));
function polar(rr,a) = [rr*cos(a),rr*sin(a)];
function tooth(a) = concat(
  [polar(root_r,a-13),polar(base_r,a-flank(base_r))],
  [for(i=[1:8]) let(rr=base_r+(tip_r-base_r)*i/8) polar(rr,a-flank(rr))],
  [for(i=[8:-1:0]) let(rr=base_r+(tip_r-base_r)*i/8) polar(rr,a+flank(rr))],
  [polar(root_r,a+13)]
);
module bore(x,y,h=30) { translate([x,y,-1]) cylinder(d=3.3,h=h); }
module hexhole(af,h) { cylinder(r=af/sqrt(3),h=h,$fn=6); }
module pinion() {
  difference() {
    union() {
      linear_extrude(8) polygon([for(k=[0:11]) each tooth(k*30)]);
      cylinder(d=14,h=13);
    }
    translate([0,0,-1]) hexhole(af,15);
    translate([0,0,10.5]) rotate([0,90,0]) cylinder(d=2.5,h=9);
  }
}
module rack() {
  // x is vehicle longitudinal, y is lift direction in this print orientation.
  difference() {
    linear_extrude(8) union() {
      translate([2.4,0]) square([4.1,67.5]);
      translate([5.9,63.5]) square([15,4]);
      for(i=[0:9]) translate([0,2.4+i*pitch])
        polygon([[2.5,-2.65],[-m,-0.76],[-m,0.76],[2.5,2.65]]);
    }
    for(x=[10,16]) translate([x,62,4]) rotate([-90,0,0]) cylinder(d=3.3,h=8);
  }
}
module carriage() {
  difference() {
    union() {
      translate([74,-38,0]) cube([14,76,12]);
      for(y=[-30,30]) translate([49,y-8,0]) cube([51,16,12]);
    }
    for(y=[-30,30]) {
      translate([54.65,y-5.35,-1]) cube([3.7,10.7,14]);
      for(x=[86,96]) bore(x,y);
    }
    for(x=[78.25,84.25]) {
      bore(x,17);
      // Rotate the flats toward each other so the two nut pockets stay separate.
      translate([x,17,9.2]) rotate([0,0,30]) hexhole(5.7,3.8);
    }
  }
}
module drop() {
  difference() {
    union() {
      translate([77,-6,0]) cube([23,12,5]);
      translate([77,-6,4]) cube([5,12,58]);
      translate([77,-6,61]) cube([23,12,5.5]);
    }
    for(x=[85,95]) bore(x,0,7);
    for(x=[86,96]) translate([x,0,60]) cylinder(d=3.3,h=8);
  }
}
module guide_foot() {
  difference() {
    union() {
      translate([31,-8,0]) cube([34,16,4]);
      translate([50,-8,3]) cube([15,16,19]);
    }
    translate([54.7,-5.25,4]) cube([3.6,10.5,19]);
    for(x=[35,45]) bore(x,0,7);
    translate([49,0,9]) rotate([0,90,0]) cylinder(d=3.3,h=18);
  }
}
if(part=="pinion") pinion();
if(part=="gauge") difference(){
  cube([15,8,3]);
  for(i=[0:2]) translate([3+4.5*i,4,-1]) hexhole(af+0.1*i,5);
}
if(part=="rack") rack();
if(part=="carriage") translate([-49,38,0]) carriage();
if(part=="drop") translate([-77,0,6]) rotate([90,0,0]) drop();
if(part=="guide_foot") translate([-31,8,0]) guide_foot();
