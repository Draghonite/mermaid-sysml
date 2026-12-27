package VehicleFamily {
    metadata def Safety;
    metadata def Critical;

    abstract part def Vehicle {
        ref part driver : Person;
        #Safety part brakes : Brake;
        ref attribute plate : String;
    }
    part def Person;
    #Safety part def Brake;
    #Safety #Critical part def Airbag;
    abstract #Safety part def Restraint;

    variation part def Engine {
        variant part petrol : PetrolEngine;
        variant ref part shared : PetrolEngine;
    }
    part def PetrolEngine;

    part car : Vehicle {
        ref part owner : Person;
        #Safety part belt : Restraint;
    }
    part spare : MissingWheel;
    abstract part anyVehicle : Vehicle;

    state def Driving {
        state idle;
        ref state cruising : Cruise;
        state parked : Park;
        transition first idle then cruising;
    }
    state def Cruise;
    state def Park;

    action def Brakes {
        #Safety action sense;
        action press;
        first sense then press;
    }
}
